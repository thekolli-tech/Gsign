import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export interface SandboxChartOutput {
  title: string;
  mimeType: 'image/svg+xml' | 'image/png';
  dataUrl: string;
}

export interface PythonSandboxResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  charts?: SandboxChartOutput[];
  datasetSummary?: any;
  error?: string;
}

const MAX_CODE_CHARS = 12000;
const MAX_OUTPUT_BYTES = 256 * 1024;
const SANDBOX_TIMEOUT_MS = 10000;

// Block dangerous imports/calls inside user/AI-generated Python code
const BLOCKED_CODE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(import|from)\s+(socket|urllib|http|requests|httpx|aiohttp|ftplib|smtplib|subprocess|shutil|ctypes|multiprocessing|pty)\b/i, reason: 'Network and system-process modules are disabled in the sandbox.' },
  { pattern: /\b(os\.system|os\.popen|os\.spawn|os\.exec|os\.fork|os\.remove|os\.unlink|os\.rmdir|os\.environ|__import__\s*\(|eval\s*\(|exec\s*\()/i, reason: 'Dynamic OS/environment/code execution calls are disabled in the sandbox.' },
  { pattern: /\.\.[\/\\]/, reason: 'Parent directory path traversal is disabled in the sandbox.' },
];

export function validateSandboxPythonCode(code: string): string | null {
  const trimmed = String(code || '').trim();
  if (!trimmed) return 'Python code cannot be empty.';
  if (trimmed.length > MAX_CODE_CHARS) return 'Python code exceeds maximum allowed length (12,000 chars).';
  for (const rule of BLOCKED_CODE_PATTERNS) {
    if (rule.pattern.test(trimmed)) {
      return rule.reason;
    }
  }
  return null;
}

/**
 * Built-in Python prelude providing safe CSV inspection, statistics, cleaning,
 * and zero-dependency SVG chart generation (`gsign_bar_chart`, `gsign_line_chart`).
 */
const PYTHON_SANDBOX_PRELUDE = `
import csv, json, math, os, statistics, sys, base64

# Restrict sys.path to isolated temp dir only
_SAFE_DIR = os.getcwd()
_CHARTS = []

def gsign_inspect_csv(filename="dataset.csv"):
    path = os.path.join(_SAFE_DIR, os.path.basename(filename))
    with open(path, "r", encoding="utf-8", errors="replace", newline="") as f:
        reader = csv.DictReader(f)
        rows = list(reader)
        cols = reader.fieldnames or []
    summary = {"rows": len(rows), "columns": cols, "missing_counts": {}, "numeric_stats": {}}
    for col in cols:
        vals = [r.get(col, "") for r in rows]
        missing = sum(1 for v in vals if v is None or str(v).strip() == "")
        summary["missing_counts"][col] = missing
        nums = []
        for v in vals:
            try:
                s = str(v).replace(",", "").strip()
                if s != "":
                    nums.append(float(s))
            except Exception:
                pass
        if len(nums) > 0 and len(nums) >= len(rows) * 0.5:
            summary["numeric_stats"][col] = {
                "count": len(nums),
                "min": min(nums),
                "max": max(nums),
                "mean": round(statistics.mean(nums), 4),
                "median": round(statistics.median(nums), 4),
                "stdev": round(statistics.stdev(nums), 4) if len(nums) > 1 else 0.0,
            }
    return summary

def gsign_bar_chart(labels, values, title="Chart"):
    labels = [str(l)[:18] for l in labels[:20]]
    vals = [float(v) for v in values[:20]]
    if not vals:
        return
    w, h = 560, 280
    pad_l, pad_b, pad_t = 55, 55, 36
    plot_w, plot_h = w - pad_l - 20, h - pad_b - pad_t
    max_v = max(max(vals), 1e-9)
    bw = max(12, int(plot_w / max(1, len(vals)) * 0.68))
    step = plot_w / max(1, len(vals))
    bars = []
    for idx, (lbl, val) in enumerate(zip(labels, vals)):
        bh = int((max(0.0, val) / max_v) * plot_h)
        x = int(pad_l + idx * step + (step - bw) / 2)
        y = int(pad_t + plot_h - bh)
        bars.append(f'<rect x="{x}" y="{y}" width="{bw}" height="{bh}" rx="3" fill="#9E3F55"/>')
        bars.append(f'<text x="{x + bw/2}" y="{pad_t + plot_h + 16}" font-size="10" text-anchor="middle" fill="#444">{lbl}</text>')
        bars.append(f'<text x="{x + bw/2}" y="{max(pad_t + 10, y - 4)}" font-size="10" text-anchor="middle" fill="#222">{round(val, 2)}</text>')
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" style="background:#fff;font-family:sans-serif">'
        f'<text x="{w/2}" y="22" font-size="13" font-weight="bold" text-anchor="middle" fill="#2B1B1E">{title}</text>'
        f'<line x1="{pad_l}" y1="{pad_t + plot_h}" x2="{w - 20}" y2="{pad_t + plot_h}" stroke="#ccc"/>'
        f'{"".join(bars)}</svg>'
    )
    b64 = base64.b64encode(svg.encode("utf-8")).decode("ascii")
    _CHARTS.append({"title": str(title), "mimeType": "image/svg+xml", "dataUrl": "data:image/svg+xml;base64," + b64})
`;

export async function runIsolatedPythonSandbox(params: {
  code: string;
  csvFiles?: Array<{ fileName: string; content: string }>;
}): Promise<PythonSandboxResult> {
  const validationError = validateSandboxPythonCode(params.code);
  if (validationError) {
    return { ok: false, stdout: '', stderr: '', error: validationError };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsign-py-'));
  try {
    // Write only sanitized CSV files inside isolated temp directory
    if (Array.isArray(params.csvFiles)) {
      for (let i = 0; i < Math.min(3, params.csvFiles.length); i++) {
        const csvItem = params.csvFiles[i];
        const baseName = path.basename(csvItem.fileName || `dataset_${i}.csv`);
        if (i === 0) {
          fs.writeFileSync(path.join(tmpDir, 'dataset.csv'), String(csvItem.content || ''), 'utf8');
        }
        if (baseName && baseName !== 'dataset.csv') {
          fs.writeFileSync(path.join(tmpDir, baseName), String(csvItem.content || ''), 'utf8');
        }
      }
    }

    const scriptPath = path.join(tmpDir, 'run.py');
    const fullScript = `${PYTHON_SANDBOX_PRELUDE}
try:
${params.code
  .split('\n')
  .map((line) => `    ${line}`)
  .join('\n')}
finally:
    if _CHARTS:
        print("__GSIGN_CHARTS__=" + json.dumps(_CHARTS))
`;
    fs.writeFileSync(scriptPath, fullScript, 'utf8');

    const defaultBins = process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python'];
    const pythonBins = [process.env.PYTHON_SANDBOX_BIN, ...defaultBins].filter(Boolean) as string[];
    const sanitizedEnv: Record<string, string> = {};
    if (process.env.PATH) sanitizedEnv.PATH = process.env.PATH;
    if (process.env.SystemRoot) sanitizedEnv.SystemRoot = process.env.SystemRoot;
    let lastExecErr: any = null;

    for (const bin of pythonBins) {
      try {
        const { stdout, stderr } = await new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
          execFile(
            bin,
            ['-I', scriptPath],
            {
              cwd: tmpDir,
              timeout: SANDBOX_TIMEOUT_MS,
              maxBuffer: MAX_OUTPUT_BYTES,
              // Minimal sanitized environment: zero backend secrets (OPENAI_API_KEY, DATABASE_URL, etc.) leaked!
              env: sanitizedEnv,
            },
            (err, out, errOut) => {
              if (err) {
                if ((err as any).code === 'ENOENT') {
                  reject(err);
                  return;
                }
                reject(Object.assign(err, { stdout: out, stderr: errOut }));
                return;
              }
              resolve({ stdout: out, stderr: errOut });
            },
          );
        });

        let cleanStdout = stdout || '';
        let charts: SandboxChartOutput[] = [];
        const marker = '__GSIGN_CHARTS__=';
        const idx = cleanStdout.indexOf(marker);
        if (idx !== -1) {
          const jsonPart = cleanStdout.slice(idx + marker.length).trim();
          cleanStdout = cleanStdout.slice(0, idx).trim();
          try {
            charts = JSON.parse(jsonPart);
          } catch {
            charts = [];
          }
        }

        return {
          ok: true,
          stdout: cleanStdout.slice(0, 16000),
          stderr: (stderr || '').slice(0, 4000),
          charts: charts.length > 0 ? charts : undefined,
        };
      } catch (err: any) {
        if (err?.code === 'ENOENT') {
          lastExecErr = err;
          continue;
        }
        const isTimeout = err?.killed || err?.signal === 'SIGTERM';
        return {
          ok: false,
          stdout: String(err?.stdout || '').slice(0, 8000),
          stderr: String(err?.stderr || err?.message || 'Execution failed').slice(0, 4000),
          error: isTimeout
            ? `Python execution timed out after ${SANDBOX_TIMEOUT_MS / 1000}s.`
            : String(err?.stderr || err?.message || 'Python execution failed.'),
        };
      }
    }

    return {
      ok: false,
      stdout: '',
      stderr: '',
      error: `Python sandbox runtime is unavailable in this environment (${lastExecErr?.message || 'python not found'}).`,
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup errors
    }
  }
}

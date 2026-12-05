import React from 'react';
import gsignLogoLight from '../../assets/gsign_logo.png';
import gsignLogoDark from '../../assets/gsign_logo_dark.png';

interface ThemeLogoProps {
  customLogoUrl?: string | null;
  alt?: string;
  className?: string;
  onClick?: () => void;
}

export const ThemeLogo: React.FC<ThemeLogoProps> = ({
  customLogoUrl,
  alt = 'GSign',
  className = 'h-9 w-9 object-contain',
  onClick,
}) => {
  const isCustomTenantLogo =
    Boolean(customLogoUrl) &&
    customLogoUrl !== '/gsign_logo.png' &&
    customLogoUrl !== gsignLogoLight;

  if (isCustomTenantLogo && customLogoUrl) {
    return <img src={customLogoUrl} alt={alt} className={className} onClick={onClick} />;
  }

  return (
    <>
      <img src={gsignLogoLight} alt={alt} className={`${className} block dark:hidden`} onClick={onClick} />
      <img src={gsignLogoDark} alt={alt} className={`${className} hidden dark:block`} onClick={onClick} />
    </>
  );
};

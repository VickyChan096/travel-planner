import React from 'react';

interface GoogleMapsPinIconProps {
  className?: string;
}

export const GoogleMapsPinIcon: React.FC<GoogleMapsPinIconProps> = ({
  className = 'w-[18px] h-[18px]',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M21.8 12.23c0-.72-.06-1.41-.18-2.07H12v3.92h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.49Z"
      fill="#4285F4"
    />
    <path
      d="M12 22c2.76 0 5.07-.91 6.76-2.48l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.92-1.8-5.73-4.22H2.86v2.64A10 10 0 0 0 12 22Z"
      fill="#34A853"
    />
    <path
      d="M6.27 13.72A6.01 6.01 0 0 1 5.95 12c0-.6.11-1.18.32-1.72V7.64H2.86A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.49l3.2-2.77Z"
      fill="#FBBC05"
    />
    <path
      d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.76 2 12 2A10 10 0 0 0 2.86 7.64l3.41 2.64C7.08 7.86 9.34 6.06 12 6.06Z"
      fill="#EA4335"
    />
  </svg>
);

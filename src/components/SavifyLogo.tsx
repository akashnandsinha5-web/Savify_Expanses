interface SavifyLogoProps {
  size?: number;
  className?: string;
}

export function SavifyLogo({ size = 32, className = '' }: SavifyLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="10" fill="#0F172A" />
      <path
        d="M9 14.5C9 12.567 10.567 11 12.5 11H27.5C29.433 11 31 12.567 31 14.5V26.5C31 28.433 29.433 30 27.5 30H12.5C10.567 30 9 28.433 9 26.5V14.5Z"
        stroke="#16A34A"
        strokeWidth="2.2"
      />
      <path
        d="M23 20.5C23 19.1193 24.1193 18 25.5 18H31V23H25.5C24.1193 23 23 21.8807 23 20.5Z"
        fill="#16A34A"
      />
      <circle cx="25.5" cy="20.5" r="1.1" fill="#0F172A" />
      <path
        d="M14 11V9.5C14 8.67157 14.6716 8 15.5 8H24.5C25.3284 8 26 8.67157 26 9.5V11"
        stroke="#4ADE80"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

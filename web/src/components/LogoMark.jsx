import { useId } from "react";

export default function LogoMark({ className }) {
  const id = useId();
  const bg = `${id}-bg`, clip = `${id}-clip`;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={bg} x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#0d1914" />
          <stop offset="100%" stopColor="#030906" />
        </linearGradient>
        <clipPath id={clip}>
          <rect x="4" y="0" width="96" height="100" />
        </clipPath>
      </defs>
      <rect width="200" height="200" rx="44" fill={`url(#${bg})`} />
      <g transform="translate(19.23 19.23) scale(1.6154)">
        <g clipPath={`url(#${clip})`} stroke="#65c86b" strokeWidth="15">
          <line x1="-10" y1="6" x2="64" y2="50" />
          <line x1="-10" y1="50" x2="64" y2="50" />
          <line x1="-10" y1="94" x2="64" y2="50" />
        </g>
        <polygon points="58,20 58,80 98,50" fill="#9bf89f" />
      </g>
    </svg>
  );
}

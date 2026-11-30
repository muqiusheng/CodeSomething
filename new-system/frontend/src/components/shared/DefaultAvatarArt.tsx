export function DefaultAvatarArt({
  variant,
  label,
  decorative = false,
}: {
  variant: number;
  label: string;
  decorative?: boolean;
}) {
  const index = ((variant % 8) + 8) % 8;
  const a11yProps = decorative
    ? {'aria-hidden': true as const}
    : {role: 'img' as const, 'aria-label': label};

  return (
    <svg className="user-avatar-art" viewBox="0 0 64 64" fill="none" {...a11yProps}>
      {index === 0 && (
        <>
          <rect width="64" height="64" fill="#E0F7EE"/>
          <circle cx="50" cy="14" r="12" fill="#A7F3D0" opacity="0.55"/>
          <line x1="32" y1="10" x2="32" y2="17" stroke="#0F766E" strokeWidth="3" strokeLinecap="round"/>
          <circle cx="32" cy="9" r="3.5" fill="#10B981"/>
          <rect x="13" y="27" width="5" height="12" rx="2.5" fill="#0F766E"/>
          <rect x="46" y="27" width="5" height="12" rx="2.5" fill="#0F766E"/>
          <rect x="16" y="17" width="32" height="31" rx="11" fill="#FFFFFF" stroke="#0F766E" strokeWidth="2.5"/>
          <rect x="20" y="23" width="24" height="15" rx="6" fill="#0F2924"/>
          <circle cx="27" cy="30.5" r="2.7" fill="#34D399"/>
          <circle cx="37" cy="30.5" r="2.7" fill="#34D399"/>
          <path d="M27.5 42.5c1.3 1.7 3 2.5 4.5 2.5s3.2-.8 4.5-2.5" stroke="#0F766E" strokeWidth="2.4" strokeLinecap="round"/>
          <path d="M21 53c2-3.5 6-5 11-5s9 1.5 11 5v11H21V53z" fill="#10B981"/>
        </>
      )}
      {index === 1 && (
        <>
          <rect width="64" height="64" fill="#FEF3C7"/>
          <circle cx="14" cy="50" r="14" fill="#FDE68A" opacity="0.7"/>
          <path d="M18 16l4 13-11-2z" fill="#F59E0B" stroke="#92400E" strokeWidth="2" strokeLinejoin="round"/>
          <path d="M46 16l-4 13 11-2z" fill="#F59E0B" stroke="#92400E" strokeWidth="2" strokeLinejoin="round"/>
          <circle cx="32" cy="35" r="17" fill="#FBBF24" stroke="#92400E" strokeWidth="2.2"/>
          <path d="M14 34c0-10 8-19 18-19s18 9 18 19" stroke="#1E293B" strokeWidth="3.5" strokeLinecap="round"/>
          <rect x="11" y="29" width="6" height="12" rx="3" fill="#334155"/>
          <rect x="47" y="29" width="6" height="12" rx="3" fill="#334155"/>
          <circle cx="26" cy="34" r="2.4" fill="#1E293B"/>
          <circle cx="38" cy="34" r="2.4" fill="#1E293B"/>
          <ellipse cx="22.5" cy="38" rx="3" ry="1.8" fill="#FB7185" opacity="0.65"/>
          <ellipse cx="41.5" cy="38" rx="3" ry="1.8" fill="#FB7185" opacity="0.65"/>
          <path d="M30.5 37.5h3l-1.5 2z" fill="#92400E"/>
          <path d="M28 41c1.3 1.4 2.7 1.4 4 0 1.3 1.4 2.7 1.4 4 0" stroke="#92400E" strokeWidth="2" strokeLinecap="round"/>
        </>
      )}
      {index === 2 && (
        <>
          <rect width="64" height="64" fill="#DBEAFE"/>
          <circle cx="50" cy="14" r="1.8" fill="#2563EB"/>
          <circle cx="14" cy="18" r="1.5" fill="#3B82F6"/>
          <circle cx="52" cy="48" r="1.6" fill="#2563EB"/>
          <path d="M18 53c2.5-5 7.5-7 14-7s11.5 2 14 7v11H18V53z" fill="#FFFFFF" stroke="#1D4ED8" strokeWidth="2.2"/>
          <circle cx="32" cy="31" r="17.5" fill="#FFFFFF" stroke="#1D4ED8" strokeWidth="2.5"/>
          <rect x="19" y="21" width="26" height="19" rx="9.5" fill="#1E293B"/>
          <path d="M23 25.5c2-1.8 4.8-2.3 7.5-2" stroke="#60A5FA" strokeWidth="2.2" strokeLinecap="round"/>
          <path d="M24.5 31.5c1-1.5 2.7-1.5 3.7 0" stroke="#93C5FD" strokeWidth="2.2" strokeLinecap="round"/>
          <path d="M35.8 31.5c1-1.5 2.7-1.5 3.7 0" stroke="#93C5FD" strokeWidth="2.2" strokeLinecap="round"/>
          <circle cx="32" cy="54" r="3" fill="#3B82F6"/>
        </>
      )}
      {index === 3 && (
        <>
          <rect width="64" height="64" fill="#FFEDD5"/>
          <circle cx="48" cy="50" r="14" fill="#FED7AA" opacity="0.7"/>
          <path d="M17 14l9 12-11 4z" fill="#EA580C"/>
          <path d="M47 14l-9 12 11 4z" fill="#EA580C"/>
          <path d="M19 18l5 8-6 2z" fill="#FFF7ED"/>
          <path d="M45 18l-5 8 6 2z" fill="#FFF7ED"/>
          <ellipse cx="32" cy="36" rx="18" ry="15.5" fill="#F97316"/>
          <path d="M14.5 36c3.5-2 8.5 1 11 5.5 2.5 4.2 4 8.5 6.5 9.5 2.5-1 4-5.3 6.5-9.5 2.5-4.5 7.5-7.5 11-5.5-.8 8.8-8.2 15.5-17.5 15.5S15.3 44.8 14.5 36z" fill="#FFF7ED"/>
          <circle cx="25.5" cy="34.5" r="2.4" fill="#1E293B"/>
          <circle cx="38.5" cy="34.5" r="2.4" fill="#1E293B"/>
          <circle cx="32" cy="41.5" r="2.6" fill="#1E293B"/>
        </>
      )}
      {index === 4 && (
        <>
          <rect width="64" height="64" fill="#EDE9FE"/>
          <circle cx="14" cy="14" r="10" fill="#DDD6FE" opacity="0.7"/>
          <path d="M18 16l6 7-8 3z" fill="#6D28D9"/>
          <path d="M46 16l-6 7 8 3z" fill="#6D28D9"/>
          <ellipse cx="32" cy="37" rx="17" ry="18" fill="#7C3AED"/>
          <ellipse cx="32" cy="46" rx="11" ry="9" fill="#F5F3FF"/>
          <circle cx="25" cy="31" r="7" fill="#FFFFFF" stroke="#4C1D95" strokeWidth="2.2"/>
          <circle cx="39" cy="31" r="7" fill="#FFFFFF" stroke="#4C1D95" strokeWidth="2.2"/>
          <line x1="32" y1="31" x2="32" y2="31" stroke="#4C1D95" strokeWidth="3" strokeLinecap="round"/>
          <circle cx="25.5" cy="31" r="2.6" fill="#1E1B4B"/>
          <circle cx="38.5" cy="31" r="2.6" fill="#1E1B4B"/>
          <path d="M29.5 36.5h5l-2.5 4.2z" fill="#FBBF24"/>
        </>
      )}
      {index === 5 && (
        <>
          <rect width="64" height="64" fill="#E6F4EA"/>
          <circle cx="18" cy="20" r="6.5" fill="#1F2937"/>
          <circle cx="46" cy="20" r="6.5" fill="#1F2937"/>
          <circle cx="32" cy="36" r="18" fill="#FFFFFF" stroke="#1F2937" strokeWidth="2.2"/>
          <ellipse cx="25" cy="34" rx="5" ry="6" transform="rotate(-14 25 34)" fill="#1F2937"/>
          <ellipse cx="39" cy="34" rx="5" ry="6" transform="rotate(14 39 34)" fill="#1F2937"/>
          <circle cx="25.5" cy="33.5" r="2" fill="#FFFFFF"/>
          <circle cx="38.5" cy="33.5" r="2" fill="#FFFFFF"/>
          <ellipse cx="20.5" cy="41" rx="3" ry="1.8" fill="#FDA4AF"/>
          <ellipse cx="43.5" cy="41" rx="3" ry="1.8" fill="#FDA4AF"/>
          <ellipse cx="32" cy="39.5" rx="2.8" ry="2" fill="#1F2937"/>
          <path d="M28.5 43c1.6 1.8 5.4 1.8 7 0" stroke="#1F2937" strokeWidth="2" strokeLinecap="round"/>
        </>
      )}
      {index === 6 && (
        <>
          <rect width="64" height="64" fill="#E0F2FE"/>
          <path d="M49 12l1.4 3.6 3.6 1.4-3.6 1.4-1.4 3.6-1.4-3.6-3.6-1.4 3.6-1.4z" fill="#38BDF8"/>
          <path
            d="M19 46h26c5.5 0 9.5-3.8 9.5-8.8 0-4.5-3.3-8.1-7.8-8.7C45.3 21.8 39.4 17 32 17c-7.8 0-14.2 5.7-15.2 13.1C12.8 31.1 10 34.4 10 38.4 10 42.8 13.8 46 19 46z"
            fill="#FFFFFF"
            stroke="#0284C7"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <circle cx="26.5" cy="34" r="2.3" fill="#0F172A"/>
          <circle cx="37.5" cy="34" r="2.3" fill="#0F172A"/>
          <ellipse cx="22.5" cy="37.5" rx="2.6" ry="1.5" fill="#F9A8D4"/>
          <ellipse cx="41.5" cy="37.5" rx="2.6" ry="1.5" fill="#F9A8D4"/>
          <path d="M29 38c1.4 1.8 4.6 1.8 6 0" stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round"/>
        </>
      )}
      {index === 7 && (
        <>
          <rect width="64" height="64" fill="#E0E7FF"/>
          <circle cx="32" cy="36" r="18.5" fill="#1E40AF"/>
          <path d="M17.5 38c0-7.5 4.2-13.5 9.2-13.5 2.4 0 4.2 1.2 5.3 3 1.1-1.8 2.9-3 5.3-3 5 0 9.2 6 9.2 13.5 0 8.5-6.4 15.5-14.5 15.5S17.5 46.5 17.5 38z" fill="#FFFFFF"/>
          <circle cx="26" cy="34.5" r="2.3" fill="#0F172A"/>
          <circle cx="38" cy="34.5" r="2.3" fill="#0F172A"/>
          <ellipse cx="21.5" cy="38.5" rx="2.8" ry="1.7" fill="#FDA4AF"/>
          <ellipse cx="42.5" cy="38.5" rx="2.8" ry="1.7" fill="#FDA4AF"/>
          <path d="M28 38.5c0-1.5 8-1.5 8 0l-4 4.5-4-4.5z" fill="#F97316"/>
        </>
      )}
    </svg>
  );
}

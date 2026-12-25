import React from 'react';

export function DisclosureChevron({expanded, className = ''}: {expanded: boolean; className?: string}) {
  return <svg className={`disclosure-chevron ${className}`} data-expanded={expanded} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m9 6 6 6-6 6"/>
  </svg>;
}

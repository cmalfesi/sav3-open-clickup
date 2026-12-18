"use client";

// Keep shared layouts, the sidebar and React Query caches mounted while the
// App Router swaps the route content. Sign-in/out still use document navigation.
export {useRouter as useSiteRouter} from 'next/navigation';

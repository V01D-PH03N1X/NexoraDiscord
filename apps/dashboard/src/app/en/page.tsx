import { Landing, landingMetadata } from '@/components/landing';

/** Englische Startseite mit eigener Adresse; die Sprache setzt `proxy.ts`. */
export const generateMetadata = () => landingMetadata('/en');

export default function HomeEn() {
  return <Landing path="/en" />;
}

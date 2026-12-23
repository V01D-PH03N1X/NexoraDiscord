import { Landing, landingMetadata } from '@/components/landing';

export const generateMetadata = () => landingMetadata('/');

export default function Home() {
  return <Landing path="/" />;
}

import { BRAND } from '../brand'

/** The company logo (falls back to the name if the image can't load). */
export default function BrandLogo({ height = 44 }: { height?: number }) {
  return <img className="brand-logo" src={BRAND.logo} alt={BRAND.name} style={{ height }} />
}

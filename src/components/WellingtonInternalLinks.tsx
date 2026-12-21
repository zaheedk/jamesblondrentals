import { Link } from "react-router-dom";

const WELLINGTON_LINKS = [
  { to: "/truck-hire-wellington", label: "Truck Hire Wellington" },
  { to: "/van-hire-wellington", label: "Van Hire Wellington" },
  { to: "/car-rental-wellington-new-zealand", label: "Car Hire Wellington" },
  { to: "/12-seater-van-hire-wellington", label: "12 Seater Van & Minibus Hire Wellington" },
  // Van satellites
  { to: "/van-hire-wellington-airport", label: "Van Hire Wellington Airport" },
  { to: "/van-hire-lower-hutt", label: "Van Hire Lower Hutt" },
  { to: "/van-hire-porirua", label: "Van Hire Porirua" },
  { to: "/van-hire-kapiti-coast", label: "Van Hire Kāpiti Coast" },
  // Truck satellites
  { to: "/truck-hire-lower-hutt", label: "Truck Hire Lower Hutt" },
  { to: "/truck-hire-porirua", label: "Truck Hire Porirua" },
  { to: "/airport/wellington", label: "Wellington Airport Car Hire" },
  { to: "/contact/wellington", label: "Contact Wellington Branch" },
];

interface Props {
  currentPath?: string;
  heading?: string;
}

export default function WellingtonInternalLinks({ currentPath, heading = "Other Wellington vehicle rentals" }: Props) {
  const links = WELLINGTON_LINKS.filter((l) => l.to !== currentPath);
  return (
    <section className="section-padding border-t bg-muted/30">
      <div className="container mx-auto container-padding max-w-5xl">
        <h2 className="text-balance mb-2">{heading}</h2>
        <p className="text-muted-foreground mb-6">
          Choose Te Aro city collection or Miramar airport car collection for Wellington trips. City pickups and returns are Monday to Saturday; commercial vehicles return to city branches during opening hours.
        </p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {links.map((l) => (
            <li key={l.to}>
              <Link to={l.to} className="text-primary hover:underline font-medium">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
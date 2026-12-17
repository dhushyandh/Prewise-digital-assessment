import "@fontsource-variable/manrope";
import "./style.css";
export const metadata = {
  icons: { icon: "/folio.svg", apple: "/folio.svg" },
  title: "Folio | Requests",
  description: "Create and review team requests",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

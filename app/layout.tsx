import type { Metadata } from "next";
import { projectName } from "./story";
import "./styles.css";

export const metadata: Metadata = {
  title: projectName,
  description: "Explore EV registrations and public charging across Washington’s 39 counties.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

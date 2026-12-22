import "./globals.css";
import Header from "@/components/Header";

export const metadata = {
  title: "Techie School — School essentials, sorted",
  description: "Order school books and essentials with a simpler, more reliable experience.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Header />
        {children}
      </body>
    </html>
  );
}

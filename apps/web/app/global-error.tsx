"use client";
import ErrorPage from "./error";
import "./style.css";
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en" className="bg-background text-foreground scheme-dark">
      <body>
        <title>Matka could not load this page</title>
        <ErrorPage retry={retry} />
      </body>
    </html>
  );
}

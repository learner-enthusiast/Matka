"use client";
import ErrorPage from "./error";
import "./style.css";
export default function GlobalError() {
  return (
    <html lang="en" className="scheme-dark bg-background text-foreground">
      <body>
        <ErrorPage />
      </body>
    </html>
  );
}

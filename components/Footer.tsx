// Open-Meteo's free plan requires this attribution wherever we show their weather data.
export function Footer() {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted sm:text-sm">
      <span>Spotly · proof of concept · Tbilisi</span>
      <a
        href="https://open-meteo.com/"
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2 hover:text-ink"
      >
        Weather data by Open-Meteo.com
      </a>
    </footer>
  );
}

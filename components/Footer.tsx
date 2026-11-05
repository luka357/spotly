// Open-Meteo's free plan requires this attribution wherever we show their weather data.
export function Footer() {
  return (
    <footer className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-muted sm:justify-between sm:text-sm">
      <span className="hidden sm:inline">Spotly · proof of concept · Tbilisi</span>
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

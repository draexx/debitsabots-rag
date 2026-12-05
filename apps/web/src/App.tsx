import { BRAND } from "@debitsabots/shared/brand";

export function App() {
  return (
    <main className="shell">
      <section className="hero">
        <p className="eyebrow">{BRAND.name}</p>
        <h1>
          Knowledge <span>Engine</span>
        </h1>
        <p className="lede">
          Un motor técnico para transformar contenido publicado en respuestas
          contextualizadas con fuentes verificables.
        </p>
        <div className="status">
          <span />
          Arquitectura base lista · ingesta e interfaz en desarrollo
        </div>
      </section>
      <footer>
        Proyecto de <a href="https://pedrocarranza.com">Pedro Carranza</a>
      </footer>
    </main>
  );
}

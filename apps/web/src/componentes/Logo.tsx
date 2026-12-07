// Logo do cabeçalho: versão branca horizontal (CLAUDE.md §9).
// Enquanto o arquivo não estiver em /assets/marca, mostra um espaço reservado.
const arquivos = import.meta.glob<string>(
  "../../../../assets/marca/scgas-horizontal-branco-transparente.png",
  { eager: true, query: "?url", import: "default" },
);
const urlLogo = Object.values(arquivos)[0];

export function Logo() {
  if (urlLogo) return <img className="logo-img" src={urlLogo} alt="SCGÁS" />;
  return (
    <span className="logo-reserva" role="img" aria-label="SCGÁS">
      logo SCGÁS
    </span>
  );
}

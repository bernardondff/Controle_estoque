import { describe, expect, it } from "vitest";
import { celulaCsv, montarCsv } from "./csv.js";
import { esquemaFiltrosHistorico, fimDoDia, formatarDataHora, hojeEmSaoPaulo, inicioDoDia } from "./historico.js";

describe("período no fuso de São Paulo", () => {
  it("o dia começa às 03:00 UTC (UTC−3) e termina no começo do dia seguinte", () => {
    expect(inicioDoDia("2026-12-08").toISOString()).toBe("2026-12-08T03:00:00.000Z");
    expect(fimDoDia("2026-12-08").toISOString()).toBe("2026-12-09T03:00:00.000Z");
    expect(fimDoDia("2026-12-31").toISOString()).toBe("2027-01-01T03:00:00.000Z");
  });

  it("formata dd/mm/aaaa HH:mm no horário local", () => {
    expect(formatarDataHora(new Date("2026-12-08T02:30:00Z"))).toBe("07/12/2026 23:30");
    expect(hojeEmSaoPaulo(new Date("2026-12-09T02:30:00Z"))).toBe("2026-12-08");
  });
});

describe("filtros do histórico", () => {
  it("aceita vazio e aplica a paginação padrão", () => {
    expect(esquemaFiltrosHistorico.parse({ item: "", tipo: "" })).toEqual({ pagina: 1, porPagina: 50 });
  });

  it("recusa data inválida, período invertido, tipo e página fora da faixa", () => {
    const r = esquemaFiltrosHistorico.safeParse({ de: "2026-02-30", tipo: "X", pagina: "0", porPagina: "5000" });
    expect(r.success).toBe(false);
    const campos = r.error!.issues.map((i) => i.path[0]);
    expect(campos).toEqual(expect.arrayContaining(["de", "tipo", "pagina", "porPagina"]));

    const invertido = esquemaFiltrosHistorico.safeParse({ de: "2026-12-08", ate: "2026-12-01" });
    expect(invertido.error!.issues[0]).toMatchObject({ path: ["ate"] });
  });
});

describe("CSV para o Excel", () => {
  it("usa BOM, ponto e vírgula e CRLF", () => {
    expect(montarCsv(["Código", "Saldo"], [["ALM000001", 3]])).toBe("﻿Código;Saldo\r\nALM000001;3\r\n");
  });

  it("protege aspas, separador, quebra de linha e fórmulas", () => {
    expect(celulaCsv('Sensor "A"; lote 2')).toBe('"Sensor ""A""; lote 2"');
    expect(celulaCsv("linha1\nlinha2")).toBe('"linha1\nlinha2"');
    expect(celulaCsv("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(celulaCsv(-2)).toBe("-2");
    expect(celulaCsv(null)).toBe("");
  });
});

function dataCivilUTC(data) {
  return Date.UTC(data.getFullYear(), data.getMonth(), data.getDate());
}

function diaDeCalendario(inicio, fim) {
  return Math.floor((dataCivilUTC(fim) - dataCivilUTC(inicio)) / 86400000);
}

function somarAno(data, quantidade) {
  const dia = data.getDate();
  const resultado = new Date(data.getFullYear() + quantidade, data.getMonth(), 1);
  resultado.setDate(Math.min(dia, new Date(resultado.getFullYear(), resultado.getMonth() + 1, 0).getDate()));
  return resultado;
}

function somarMes(data, quantidade) {
  const total = data.getFullYear() * 12 + data.getMonth() + quantidade;
  const ano = Math.floor(total / 12);
  const mes = total % 12;
  return new Date(ano, mes, Math.min(data.getDate(), new Date(ano, mes + 1, 0).getDate()));
}

export function lerDataLocal(valor) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const [ano, mes, dia] = valor.split("-").map(Number);
  const data = new Date(ano, mes - 1, dia);
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia
    ? data
    : null;
}

export function dataParaCampo(data) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

export function contarTempoDesde(inicio, agora = new Date()) {
  if (inicio > agora) {
    return { futuro: true, diasAte: Math.max(0, diaDeCalendario(agora, inicio)) };
  }

  let cursor = new Date(inicio);
  let anos = 0;
  let proximo = somarAno(cursor, 1);
  while (proximo <= agora) {
    cursor = proximo;
    anos += 1;
    proximo = somarAno(cursor, 1);
  }

  let meses = 0;
  proximo = somarMes(cursor, 1);
  while (proximo <= agora) {
    cursor = proximo;
    meses += 1;
    proximo = somarMes(cursor, 1);
  }

  return {
    futuro: false,
    diasTotais: Math.max(0, diaDeCalendario(inicio, agora)),
    anos,
    meses,
    dias: Math.max(0, diaDeCalendario(cursor, agora)),
    horas: agora.getHours(),
    minutos: agora.getMinutes(),
    segundos: agora.getSeconds()
  };
}

export function textoTempoAnosMesesDias(contagem) {
  const anos = contagem.anos;
  const meses = contagem.meses;
  const dias = contagem.dias;
  return `${anos} ${anos === 1 ? "ano" : "anos"}, ${meses} ${meses === 1 ? "mês" : "meses"} e ${dias} ${dias === 1 ? "dia" : "dias"}`;
}

export function proximaOcorrencia(recordacao, hoje = new Date()) {
  const original = lerDataLocal(recordacao?.data);
  if (!original || !(hoje instanceof Date) || Number.isNaN(hoje.getTime())) return null;

  const dataHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const repeticao = ["mensal", "nenhuma"].includes(recordacao.repeticao)
    ? recordacao.repeticao
    : "anual";
  let data;
  let numero = null;

  if (repeticao === "nenhuma") {
    if (original < dataHoje) return null;
    data = original;
  } else if (repeticao === "mensal") {
    if (original >= dataHoje) {
      data = original;
      numero = 0;
    } else {
      let indiceMes = dataHoje.getFullYear() * 12 + dataHoje.getMonth();
      const criarDataMensal = (indice) => {
        const ano = Math.floor(indice / 12);
        const mes = indice % 12;
        const ultimoDia = new Date(ano, mes + 1, 0).getDate();
        return new Date(ano, mes, Math.min(original.getDate(), ultimoDia));
      };
      data = criarDataMensal(indiceMes);
      if (data < dataHoje) {
        indiceMes += 1;
        data = criarDataMensal(indiceMes);
      }
      if (data < original) data = original;
      numero = (data.getFullYear() - original.getFullYear()) * 12
        + data.getMonth() - original.getMonth();
    }
  } else if (original >= dataHoje) {
    data = original;
    numero = 0;
  } else {
    const criarDataAnual = (ano) => {
      const ultimoDia = new Date(ano, original.getMonth() + 1, 0).getDate();
      return new Date(ano, original.getMonth(), Math.min(original.getDate(), ultimoDia));
    };
    data = criarDataAnual(dataHoje.getFullYear());
    if (data < dataHoje) data = criarDataAnual(dataHoje.getFullYear() + 1);
    if (data < original) data = original;
    numero = data.getFullYear() - original.getFullYear();
  }

  return {
    data,
    diasFaltam: diaDeCalendario(dataHoje, data),
    numero
  };
}

export function textoContagemDias(data, agora = new Date()) {
  const resultado = contarTempoDesde(data, agora);
  return resultado.futuro
    ? `Faltam ${resultado.diasAte} ${resultado.diasAte === 1 ? "dia" : "dias"}`
    : `${resultado.diasTotais} ${resultado.diasTotais === 1 ? "dia" : "dias"}`;
}

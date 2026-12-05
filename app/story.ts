export const questions = [
  { id: "charging-gap", tab: "overview", title: "County gaps", hint: "Vehicles per plug", icon: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15", label: "Which counties have the most and fewest vehicles per public plug?" },
  { id: "evs-and-plugs", tab: "overview", title: "EVs & plugs", hint: "By county", icon: "M3 3v18h18 M7 16h1 M11 11h1 M15 13h1 M19 6h1", label: "Do counties with more electric vehicles have more public plugs?" },
  { id: "registration-growth", tab: "history", title: "EV growth", hint: "Trends & brands", icon: "M3 18l6-7 4 4 8-10 M15 5h6v6", label: "How has electric vehicle ownership grown, and which brands are most common?" },
  { id: "vehicle-mix", tab: "history", title: "Vehicle mix", hint: "Types by year", icon: "M10 3a9 9 0 1 0 11 11H10z M14 3v7h7a8 8 0 0 0-7-7z", label: "How has the mix of fully electric vehicles and plug-in hybrids changed?" },
  { id: "electric-range", tab: "breakdowns", title: "Driving range", hint: "Year & brand", icon: "M3 7h16v10H3z M22 10v4 M7 10v4 M11 10v4", label: "How far can vehicles go on electricity by model year and brand?" },
  { id: "fast-charging", tab: "breakdowns", title: "Fast charging", hint: "Share of plugs", icon: "M14 2L4 14h7l-1 8 10-13h-7z", label: "How many public plugs offer fast charging?" },
  { id: "charging-networks", tab: "breakdowns", title: "Networks", hint: "Plugs by operator", icon: "M9 3h6v5H9z M12 8v4 M5 16v-4h14v4 M2 16h6v5H2z M16 16h6v5h-6z", label: "Which charging networks have the most plugs, and where are they?" },
] as const;

export const count = new Intl.NumberFormat("en-US");
export const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const monthLabel = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
export const readableMonth = (month: string) => monthLabel.format(new Date(month));

export const vehicleTypes: Record<string, string> = {
  BEV: "Fully electric",
  PHEV: "Plug-in hybrid",
};

export function rankCorrelation(points: [number, number][]) {
  if (points.length < 2) return null;
  function ranks(values: number[]) {
    const sorted = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
    const result = Array<number>(values.length);
    for (let start = 0; start < sorted.length;) {
      let end = start + 1;
      while (end < sorted.length && sorted[end].value === sorted[start].value) end++;
      for (let i = start; i < end; i++) result[sorted[i].index] = (start + end - 1) / 2;
      start = end;
    }
    return result;
  }
  const x = ranks(points.map(([value]) => value));
  const y = ranks(points.map(([, value]) => value));
  const mean = (points.length - 1) / 2;
  let product = 0;
  let xSquare = 0;
  let ySquare = 0;
  for (let i = 0; i < x.length; i++) {
    const a = x[i] - mean;
    const b = y[i] - mean;
    product += a * b;
    xSquare += a * a;
    ySquare += b * b;
  }
  return xSquare && ySquare ? product / Math.sqrt(xSquare * ySquare) : null;
}

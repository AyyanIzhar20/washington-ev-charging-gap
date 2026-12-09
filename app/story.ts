export const projectName = "Washington EV Adoption";

export const count = new Intl.NumberFormat("en-US");
export const decimal = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
});
const monthLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export const readableMonth = (month: string) =>
  monthLabel.format(new Date(month));
export const vehicleTypes: Record<string, string> = {
  BEV: "Fully electric",
  PHEV: "Plug-in hybrid",
};

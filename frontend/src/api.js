export async function request(path = "", data) {
  const response = await fetch(
    "/api/" + (path === "health" ? path : "incidents" + path),
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
  );
  const result = await response.json().catch(() => null);
  if (!response.ok || !result)
    throw new Error(
      result?.detail || "Cannot reach IncidentMind. Check the API and refresh.",
    );
  return result;
}

export const levels = ["Critical", "High", "Medium", "Low"];
export const stamp = (date) =>
  new Date(date).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const number = (id) => "INC-" + String(id).padStart(4, "0");

export const example = {
  title: "Database connection exhaustion",
  description:
    "Checkout requests are timing out. PostgreSQL is near its connection limit, and idle connections continue to grow after traffic drops.",
  severity: "High",
  services: "checkout-api, PostgreSQL",
  logs: "Timeout acquiring connection from pool\nFATAL: remaining connection slots are reserved",
};

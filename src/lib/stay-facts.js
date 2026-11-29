// The stay page's overview lines, in Airbnb's order:
//   placeLine  -> "Entire villa in Anjuna, Goa"
//   stayFactsLine -> "2 guests · 1 bedroom · 2 beds · 1 bath"
// Each count gets its own plural (the page used to say "2 Bedroom", "1 Bathroom").

const count = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function stayFactsLine(p) {
  return [
    [count(p?.guests), "guest", "guests"],
    [count(p?.bedrooms), "bedroom", "bedrooms"],
    [count(p?.beds), "bed", "beds"],
    [count(p?.bathrooms), "bath", "baths"],
  ]
    .filter(([n]) => n !== null)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)
    .join(" · ");
}

// placeType is "entire" or "room" (the listing wizard's two choices).
export function placeLine(p) {
  // wizard ids ("tiny_house") read as words
  const type = typeof p?.propertyType === "string" ? p.propertyType.trim().toLowerCase().replace(/[_-]+/g, " ") : "";
  const kind =
    p?.placeType === "room"
      ? `room in ${type || "a home"}`
      : p?.placeType === "entire"
        ? `entire ${type || "place"}`
        : type;
  const where = [p?.address?.city, p?.address?.state].filter((v) => typeof v === "string" && v.trim()).join(", ");
  const line = [kind, where && `in ${where}`].filter(Boolean).join(" ");
  return line ? line[0].toUpperCase() + line.slice(1) : "";
}

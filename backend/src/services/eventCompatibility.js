const key = (value) => typeof value === "string" ? value.trim().toLocaleLowerCase() : "";

export function eventCompatibility(student = {}, event = {}) {
  let status = "unknown";
  let label = "Location not set";
  const mode = String(event.mode || "").trim().toLowerCase();
  if (mode === "online") {
    status = "online";
    label = "Online: anyone can join";
  } else if (["in-person", "offline", "hybrid"].includes(mode)) {
    if (![event.city, event.state, event.country].some((location) => key(location))) return { status, label, canShareCosts: Boolean(student.canContributeToCosts) };
    const sameCity = key(student.homeCity) && key(event.city) && key(student.homeCity) === key(event.city);
    const sameState = key(student.homeState) && key(event.state) && key(student.homeState) === key(event.state);
    const sameCountry = key(student.country) && key(event.country) && key(student.country) === key(event.country);
    const travel = student.travelPreference || "";
    if (sameCity) { status = "local"; label = "Local"; }
    else if (travel === "international") { status = "can_travel"; label = "Can travel"; }
    else if (travel === "state" && sameState) { status = "can_travel"; label = "Can travel"; }
    else if (travel === "country" && sameCountry) { status = "can_travel"; label = "Can travel"; }
    else if (travel === "local" && key(student.homeCity) && key(event.city)) { status = "cannot_travel"; label = "Cannot travel"; }
    else if (travel === "state" && key(student.homeState) && key(event.state)) { status = "cannot_travel"; label = "Cannot travel"; }
    else if (travel === "country" && key(student.country) && key(event.country)) { status = "cannot_travel"; label = "Cannot travel"; }
  }
  return { status, label, canShareCosts: Boolean(student.canContributeToCosts) };
}

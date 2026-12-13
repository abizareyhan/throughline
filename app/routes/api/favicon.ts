import { redirect } from "react-router";

/** Browsers still ask for /favicon.ico; point them at the SVG icon. */
export function loader() {
  return redirect("/favicon.svg", 301);
}

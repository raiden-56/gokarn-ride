import { permanentRedirect } from "next/navigation";

/** The itineraries live on the Explore page. */
export default function RoutesIndex() {
  permanentRedirect("/explore#routes");
}

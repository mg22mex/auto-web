import { redirect } from "next/navigation";

/** Legacy route — redirects so old bookmarks / external links do not 404. */
export default function GarantiasRedirectPage() {
  redirect("/");
}

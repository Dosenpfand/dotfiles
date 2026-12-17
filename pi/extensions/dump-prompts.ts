import { writeFileSync } from "node:fs";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.on("before_provider_request", (event) => {
    writeFileSync("pi-request.json", JSON.stringify(event.payload, null, 2));
  });
}

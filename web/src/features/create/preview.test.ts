import { describe, expect, it } from "vitest";
import { preview } from "./preview";
import { buildResource, templatesOf } from "./templates";

describe("the preview of a new resource", () => {
  it("is aligned, with its blocks one inside another", () => {
    const [machine] = templatesOf["Google Cloud"].filter(
      ({ type }) => type === "google_compute_instance",
    );
    expect(
      preview(
        buildResource(machine, "web", {
          "network_interface.subnetwork": "google_compute_subnetwork.app.id",
        }),
      ),
    ).toBe(`resource "google_compute_instance" "web" {
  name         = "web"
  machine_type = "e2-micro"
  zone         = "us-central1-a"

  boot_disk {
    initialize_params {
      image = "debian-cloud/debian-13"
    }
  }

  network_interface {
    subnetwork = google_compute_subnetwork.app.id
  }
}`);
  });

  it("leaves a value of several lines out of the column", () => {
    expect(
      preview({
        type: "x",
        name: "y",
        attributes: [
          { name: "a", value: 1 },
          { name: "long_one", value: true },
          { name: "policy", expression: "jsonencode({\n  a = 1\n})" },
          { name: "b", value: "2" },
        ],
      }),
    ).toBe(`resource "x" "y" {
  a        = 1
  long_one = true
  policy = jsonencode({
    a = 1
  })
  b = "2"
}`);
  });
});

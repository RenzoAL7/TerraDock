package terraform

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func practice(a Analysis, id string) (Practice, bool) {
	for _, p := range a.Practices {
		if p.ID == id {
			return p, true
		}
	}
	return Practice{}, false
}

// Every practice has cases that meet it, that do not, that cannot be told and
// that it does not apply to ("").
func TestPractices(t *testing.T) {
	const bucket = "resource \"aws_s3_bucket\" \"a\" {}\n"
	db := func(body string) string {
		return "resource \"aws_db_instance\" \"a\" {\n" + body + "\n}\n"
	}
	rule := func(body string) string {
		return "resource \"aws_vpc_security_group_ingress_rule\" \"a\" {\n" + body + "\n}\n"
	}
	listener := func(body string) string {
		return "resource \"aws_lb_listener\" \"a\" {\n" + body + "\n}\n"
	}
	subnet := func(name, zone string) string {
		if zone != "" {
			zone = "availability_zone = " + zone
		}
		return "resource \"aws_subnet\" \"" + name + "\" {\n" + zone + "\n}\n"
	}
	versioning := func(bucket, status string) string {
		return "resource \"aws_s3_bucket_versioning\" \"a\" {\n bucket = " + bucket + "\n versioning_configuration {\n status = " + status + "\n }\n}\n"
	}
	open := "cidr_ipv4 = \"0.0.0.0/0\"\n"
	for _, tt := range []struct{ id, name, source, want string }{
		{"ssh-closed", "no groups", bucket, ""},
		{"ssh-closed", "group without rules", `resource "aws_security_group" "a" {}`, "ok"},
		{"ssh-closed", "open", rule(open + "ip_protocol = \"tcp\"\nfrom_port = 22\nto_port = 22"), "improve"},
		{"ssh-closed", "other port", rule(open + "ip_protocol = \"tcp\"\nfrom_port = 443\nto_port = var.to"), "ok"},
		{"ssh-closed", "known range", rule("cidr_ipv4 = \"10.0.0.0/8\"\nip_protocol = \"tcp\"\nfrom_port = var.p\nto_port = 22"), "ok"},
		{"ssh-closed", "range in a variable", rule("cidr_ipv4 = var.cidr\nip_protocol = \"tcp\"\nfrom_port = 22\nto_port = 22"), "unknown"},
		{"ssh-closed", "protocol in a variable", rule(open + "ip_protocol = var.protocol\nfrom_port = 0\nto_port = 0"), "unknown"},
		{"ssh-closed", "dynamic rules", "resource \"aws_security_group\" \"a\" {\n dynamic \"ingress\" {\n for_each = var.rules\n content {}\n }\n}", "unknown"},
		{"ssh-closed", "outbound", "resource \"aws_security_group_rule\" \"a\" {\n type = \"egress\"\n protocol = \"-1\"\n cidr_blocks = [\"0.0.0.0/0\"]\n}", ""},
		{"ssh-closed", "direction in a variable", "resource \"aws_security_group_rule\" \"a\" {\n type = var.type\n protocol = \"-1\"\n cidr_blocks = [\"0.0.0.0/0\"]\n}", "unknown"},

		{"secrets", "nothing that needs one", bucket + "provider \"aws\" {}\n", ""},
		{"secrets", "managed by AWS", db("manage_master_user_password = true"), "ok"},
		{"secrets", "written", db(`password = "hunter2-example"`), "improve"},
		{"secrets", "null", db("password = null"), "ok"},
		{"secrets", "variable", "variable \"p\" {\n sensitive = true\n}\n" + db("password = var.p"), "ok"},
		{"secrets", "variable with a default", "variable \"p\" {\n default = \"hunter2-example\"\n}\n" + db("password = var.p"), "improve"},
		{"secrets", "local", "locals {\n p = \"hunter2-example\"\n}\n" + db("password = local.p"), "improve"},
		{"secrets", "other resource", db("password = random_password.p.result"), "ok"},
		{"secrets", "keys in the provider", "provider \"aws\" {\n access_key = \"AKIAEXAMPLE\"\n}\n", "improve"},
		{"secrets", "constant JSON", "resource \"aws_secretsmanager_secret_version\" \"a\" {\n secret_string = jsonencode({ p = \"hunter2-example\" })\n}", "improve"},
		{"secrets", "a file", "resource \"aws_secretsmanager_secret_version\" \"a\" {\n secret_string = file(\"p.txt\")\n}", "unknown"},

		{"db-private", "no database", bucket, ""},
		{"db-private", "by default", db(""), "ok"},
		{"db-private", "public", db("publicly_accessible = true"), "improve"},
		{"db-private", "variable", db("publicly_accessible = var.p"), "unknown"},

		{"db-encrypted", "by default", db(""), "improve"},
		{"db-encrypted", "encrypted", db("storage_encrypted = true"), "ok"},
		{"db-encrypted", "variable", db("storage_encrypted = var.e"), "unknown"},
		{"db-encrypted", "replica", db("replicate_source_db = var.source"), "unknown"},

		{"db-backup", "by default", db(""), "improve"},
		{"db-backup", "one day", db("backup_retention_period = 1"), "improve"},
		{"db-backup", "a week", db("backup_retention_period = 7"), "ok"},
		{"db-backup", "variable", db("backup_retention_period = var.days"), "unknown"},

		{"db-protected", "by default", db(""), "improve"},
		{"db-protected", "protected", db("deletion_protection = true"), "ok"},
		{"db-protected", "variable", db("deletion_protection = var.p"), "unknown"},

		{"s3-private", "no buckets", db(""), ""},
		{"s3-private", "by default", bucket, "ok"},
		{"s3-private", "public ACL", bucket + "resource \"aws_s3_bucket_acl\" \"a\" {\n acl = \"public-read\"\n}", "improve"},
		{"s3-private", "ACL in a variable", bucket + "resource \"aws_s3_bucket_acl\" \"a\" {\n acl = var.acl\n}", "unknown"},
		{"s3-private", "block turned off", bucket + "resource \"aws_s3_bucket_public_access_block\" \"a\" {\n block_public_acls = true\n}", "improve"},
		{"s3-private", "block turned on", bucket + "resource \"aws_s3_bucket_public_access_block\" \"a\" {\n block_public_acls = true\n block_public_policy = true\n ignore_public_acls = true\n restrict_public_buckets = true\n}", "ok"},

		{"s3-versioning", "no buckets", db(""), ""},
		{"s3-versioning", "missing", bucket, "improve"},
		{"s3-versioning", "enabled", bucket + versioning("aws_s3_bucket.a.id", `"Enabled"`), "ok"},
		{"s3-versioning", "suspended", bucket + versioning("aws_s3_bucket.a.id", `"Suspended"`), "improve"},
		{"s3-versioning", "status in a variable", bucket + versioning("aws_s3_bucket.a.id", "var.s"), "unknown"},
		{"s3-versioning", "bucket in a variable", bucket + versioning("var.bucket", `"Enabled"`), "unknown"},
		{"s3-versioning", "one of two", bucket + "resource \"aws_s3_bucket\" \"b\" {}\n" + versioning("aws_s3_bucket.a.id", `"Enabled"`), "improve"},
		{"s3-versioning", "inside the bucket", "resource \"aws_s3_bucket\" \"a\" {\n versioning {\n enabled = true\n }\n}", "ok"},

		{"web-https", "no listeners", bucket, ""},
		{"web-https", "HTTPS", listener(`protocol = "HTTPS"`), "ok"},
		{"web-https", "HTTP to the servers", listener("protocol = \"HTTP\"\ndefault_action {\n type = \"forward\"\n}"), "improve"},
		{"web-https", "HTTP by default", listener("default_action {\n type = \"forward\"\n}"), "improve"},
		{"web-https", "redirect", listener("protocol = \"HTTP\"\ndefault_action {\n type = \"redirect\"\n redirect {\n protocol = \"HTTPS\"\n }\n}"), "ok"},
		{"web-https", "variable", listener("protocol = var.p"), "unknown"},
		{"web-https", "TCP", listener("protocol = \"TCP\"\ndefault_action {\n type = \"forward\"\n}"), ""},

		{"zones", "no subnets", bucket, ""},
		{"zones", "one subnet", subnet("a", ""), "improve"},
		{"zones", "same zone", subnet("a", `"us-east-1a"`) + subnet("b", `"us-east-1a"`), "improve"},
		{"zones", "two zones", subnet("a", `"us-east-1a"`) + subnet("b", `"us-east-1b"`), "ok"},
		{"zones", "chosen by AWS", subnet("a", "") + subnet("b", ""), "unknown"},
		{"zones", "one known", subnet("a", `"us-east-1a"`) + subnet("b", "var.zone"), "unknown"},
		{"zones", "repeated", "resource \"aws_subnet\" \"a\" {\n count = 2\n}", "unknown"},

		{"versions", "no AWS", `variable "a" {}`, ""},
		{"versions", "missing", bucket, "improve"},
		{"versions", "pinned", bucket + "terraform {\n required_providers {\n aws = {\n source = \"hashicorp/aws\"\n version = \"~> 6.0\"\n }\n }\n}", "ok"},
		{"versions", "only the source", bucket + "terraform {\n required_providers {\n aws = {\n source = \"hashicorp/aws\"\n }\n }\n}", "improve"},

		{"tags", "nothing billed", subnet("a", ""), ""},
		{"tags", "missing", bucket, "improve"},
		{"tags", "empty", "resource \"aws_s3_bucket\" \"a\" {\n tags = {}\n}", "improve"},
		{"tags", "tagged", "resource \"aws_s3_bucket\" \"a\" {\n tags = { Project = \"demo\" }\n}", "ok"},
		{"tags", "from the provider", bucket + "provider \"aws\" {\n default_tags {\n tags = { Project = \"demo\" }\n }\n}", "ok"},
	} {
		t.Run(tt.id+"/"+tt.name, func(t *testing.T) {
			a := Parse(map[string]string{"main.tf": tt.source})
			if !a.Valid {
				t.Fatalf("invalid case: %#v", a.Diagnostics)
			}
			got, _ := practice(a, tt.id)
			if got.Status != tt.want {
				t.Fatalf("got %q, want %q: %#v", got.Status, tt.want, got)
			}
			for _, target := range got.Targets {
				if target.File != "main.tf" || target.Line < 1 {
					t.Fatalf("target without a place in the code: %#v", target)
				}
			}
			if tt.want == "ok" && len(got.Targets) != 0 {
				t.Fatalf("a met practice points at something: %#v", got)
			}
		})
	}
}

func TestPracticesNeverRepeatASecret(t *testing.T) {
	a := Parse(map[string]string{"main.tf": "resource \"aws_db_instance\" \"a\" {\n  password = \"hunter2-example\"\n}\n"})
	encoded, err := json.Marshal(a.Practices)
	if err != nil || strings.Contains(string(encoded), "hunter2") {
		t.Fatalf("the value left the code: %s %v", encoded, err)
	}
	if p, _ := practice(a, "secrets"); len(p.Targets) != 1 || p.Targets[0].Line != 2 || p.Targets[0].ResourceID != "aws_db_instance.a" {
		t.Fatalf("wrong place: %#v", p)
	}
}

// Files that are not read may hold what seems to be missing.
func TestPracticesWithUnreadFiles(t *testing.T) {
	a := Parse(map[string]string{"main.tf": "resource \"aws_s3_bucket\" \"a\" {}\n", "more.tf.json": "{}"})
	for _, id := range []string{"versions", "s3-versioning"} {
		if p, _ := practice(a, id); p.Status != "unknown" {
			t.Errorf("%s: %#v", id, p)
		}
	}
}

func TestPracticesOfTheExample(t *testing.T) {
	files := map[string]string{}
	paths, err := filepath.Glob("../../examples/web-app/*.tf")
	if err != nil || len(paths) == 0 {
		t.Fatal("example not found", err)
	}
	for _, path := range paths {
		content, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		files[filepath.Base(path)] = string(content)
	}
	got := []string{}
	for _, p := range Parse(files).Practices {
		got = append(got, p.ID+":"+p.Status)
	}
	want := "ssh-closed:improve secrets:ok db-private:ok db-encrypted:improve s3-private:ok db-backup:improve db-protected:improve s3-versioning:improve zones:ok versions:improve tags:ok"
	if strings.Join(got, " ") != want {
		t.Fatalf("got  %s\nwant %s", strings.Join(got, " "), want)
	}
}

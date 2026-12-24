package terraform

import (
	"strings"

	"github.com/hashicorp/hcl/v2/hclsyntax"
)

// Results of a practice. A practice that does not apply to the project is left
// out, and what cannot be read from the code is never reported as met.
const (
	practiceOK      = "ok"
	practiceImprove = "improve"
	practiceUnknown = "unknown"
)

// practiceCheck collects what each declaration says about one practice.
type practiceCheck struct {
	id      string
	applies bool
	improve []PracticeTarget
	unknown []PracticeTarget
	// status is set when there is a result but no declaration to point at.
	status string
}

func (c *practiceCheck) add(status string, target PracticeTarget) {
	c.applies = true
	switch status {
	case practiceImprove:
		c.improve = append(c.improve, target)
	case practiceUnknown:
		c.unknown = append(c.unknown, target)
	}
}

func (c *practiceCheck) result() Practice {
	switch {
	case c.status != "":
		return Practice{ID: c.id, Status: c.status, Targets: []PracticeTarget{}}
	case len(c.improve) > 0:
		return Practice{ID: c.id, Status: practiceImprove, Targets: c.improve}
	case len(c.unknown) > 0:
		return Practice{ID: c.id, Status: practiceUnknown, Targets: c.unknown}
	default:
		return Practice{ID: c.id, Status: practiceOK, Targets: []PracticeTarget{}}
	}
}

// module is what the practices look at: the declarations of the folder.
type module struct {
	decls []declaration
	byID  map[string]int
	// settings are the terraform blocks, which are not diagram declarations.
	settings []settingsBlock
	// partial means some files were not read, so an absence proves nothing.
	partial bool
}

type settingsBlock struct {
	file  string
	block *hclsyntax.Block
}

// checkPractices reviews a short list of documented practices using literals
// and direct references only. The interface explains each one by its ID; the
// texts and their sources are in web/src/features/analysis/practices.ts.
func checkPractices(m module) []Practice {
	practices := []Practice{}
	for _, check := range []struct {
		id  string
		run func(module, *practiceCheck)
	}{
		{"ssh-closed", checkSSH},
		{"secrets", checkSecrets},
		{"db-private", checkDatabasePrivate},
		{"db-encrypted", checkDatabaseEncrypted},
		{"s3-private", checkBucketPrivate},
		{"web-https", checkHTTPS},
		{"db-backup", checkDatabaseBackup},
		{"db-protected", checkDatabaseProtected},
		{"s3-versioning", checkBucketVersioning},
		{"zones", checkZones},
		{"versions", checkVersions},
		{"tags", checkTags},
	} {
		c := &practiceCheck{id: check.id}
		check.run(m, c)
		if c.applies {
			practices = append(practices, c.result())
		}
	}
	return practices
}

// managed visits the resources of one type.
func (m module) managed(resourceType string, visit func(declaration)) {
	for _, d := range m.decls {
		if d.block.Type == "resource" && d.resource.Type == resourceType {
			visit(d)
		}
	}
}

// isAWSProvider covers the default configuration and its aliases.
func isAWSProvider(d declaration) bool {
	return d.block.Type == "provider" && len(d.block.Labels) == 1 && d.block.Labels[0] == "aws"
}

func targetOf(d declaration) PracticeTarget {
	return PracticeTarget{ResourceID: d.resource.ID, File: d.resource.File, Line: d.resource.Line}
}

// targetAt points to the attribute when it is written, or to the block.
func targetAt(d declaration, body *hclsyntax.Body, name string) PracticeTarget {
	target := targetOf(d)
	if attr := body.Attributes[name]; attr != nil {
		target.Line = attr.NameRange.Start.Line
	}
	return target
}

// flag reads a boolean argument: improve unless it has the wanted value.
func flag(body *hclsyntax.Body, name string, want, byDefault bool) string {
	value := byDefault
	if attr := body.Attributes[name]; attr != nil {
		literal, ok := literalValue(attr.Expr)
		boolean, isBool := literal.(bool)
		if !ok || !isBool {
			return practiceUnknown
		}
		value = boolean
	}
	if value == want {
		return practiceOK
	}
	return practiceImprove
}

func checkSSH(m module, c *practiceCheck) {
	m.managed("aws_security_group", func(d declaration) {
		c.applies = true
		if d.block.Body.Attributes["ingress"] != nil {
			c.add(practiceUnknown, targetAt(d, d.block.Body, "ingress"))
		}
		for _, nested := range d.block.Body.Blocks {
			target := targetOf(d)
			target.Line = nested.TypeRange.Start.Line
			if nested.Type == "ingress" {
				c.add(publicSSH(nested.Body), target)
			}
			if nested.Type == "dynamic" && len(nested.Labels) == 1 && nested.Labels[0] == "ingress" {
				c.add(practiceUnknown, target)
			}
		}
	})
	m.managed("aws_security_group_rule", func(d declaration) {
		direction, ok := stringAttribute(d.block.Body, "type")
		if ok && direction != "ingress" {
			return
		}
		status := publicSSH(d.block.Body)
		if !ok && status == practiceImprove {
			status = practiceUnknown
		}
		c.add(status, targetOf(d))
	})
	m.managed("aws_vpc_security_group_ingress_rule", func(d declaration) {
		c.add(publicSSH(d.block.Body), targetOf(d))
	})
}

// secretArguments hold a credential that must not be written in the code.
var secretArguments = map[string][]string{
	"aws_db_instance":                   {"password"},
	"aws_rds_cluster":                   {"master_password"},
	"aws_secretsmanager_secret_version": {"secret_string"},
}

func checkSecrets(m module, c *practiceCheck) {
	for _, d := range m.decls {
		names := secretArguments[d.resource.Type]
		if isAWSProvider(d) {
			names = []string{"access_key", "secret_key", "token"}
		} else if d.block.Type != "resource" || names == nil {
			continue
		}
		for _, name := range names {
			attr := d.block.Body.Attributes[name]
			if attr == nil {
				// A provider without keys is how it should be, not a result.
				if d.block.Type == "resource" {
					c.applies = true
				}
				continue
			}
			c.add(m.writtenSecret(attr.Expr), targetAt(d, d.block.Body, name))
		}
	}
}

// writtenSecret tells whether the value itself is in the code, directly or one
// step away (a local value or the default of a variable).
func (m module) writtenSecret(expr hclsyntax.Expression) string {
	if value, literal := literalValue(expr); literal {
		if value == "" {
			return practiceOK
		}
		return practiceImprove
	}
	if traversal, direct := expr.(*hclsyntax.ScopeTraversalExpr); direct {
		index, exists := m.byID[referenceID(traversal.Traversal)]
		if !exists {
			return practiceOK
		}
		source := m.decls[index].attr
		if m.decls[index].block.Type == "variable" {
			source = m.decls[index].block.Body.Attributes["default"]
		}
		if source != nil {
			if value, literal := literalValue(source.Expr); literal && value != "" {
				return practiceImprove
			}
		}
		return practiceOK
	}
	if _, null := expr.(*hclsyntax.LiteralValueExpr); null || len(expr.Variables()) > 0 {
		return practiceOK
	}
	if call, ok := expr.(*hclsyntax.FunctionCallExpr); ok && call.Name == "jsonencode" {
		return practiceImprove
	}
	return practiceUnknown
}

func checkDatabasePrivate(m module, c *practiceCheck) {
	m.managed("aws_db_instance", func(d declaration) {
		c.add(flag(d.block.Body, "publicly_accessible", false, false), targetAt(d, d.block.Body, "publicly_accessible"))
	})
}

// inherits reports whether the database copies its settings from another one.
func inherits(body *hclsyntax.Body) bool {
	if body.Attributes["replicate_source_db"] != nil || body.Attributes["snapshot_identifier"] != nil {
		return true
	}
	for _, nested := range body.Blocks {
		if nested.Type == "restore_to_point_in_time" || nested.Type == "s3_import" {
			return true
		}
	}
	return false
}

func checkDatabaseEncrypted(m module, c *practiceCheck) {
	m.managed("aws_db_instance", func(d declaration) {
		status := flag(d.block.Body, "storage_encrypted", true, false)
		if d.block.Body.Attributes["storage_encrypted"] == nil && inherits(d.block.Body) {
			status = practiceUnknown
		}
		c.add(status, targetAt(d, d.block.Body, "storage_encrypted"))
	})
}

func checkDatabaseBackup(m module, c *practiceCheck) {
	const week = 7
	m.managed("aws_db_instance", func(d declaration) {
		status := practiceImprove
		if d.block.Body.Attributes["backup_retention_period"] != nil {
			days, literal := numberAttribute(d.block.Body, "backup_retention_period")
			if !literal {
				status = practiceUnknown
			} else if days >= week {
				status = practiceOK
			}
		} else if inherits(d.block.Body) {
			status = practiceUnknown
		}
		c.add(status, targetAt(d, d.block.Body, "backup_retention_period"))
	})
}

func checkDatabaseProtected(m module, c *practiceCheck) {
	m.managed("aws_db_instance", func(d declaration) {
		c.add(flag(d.block.Body, "deletion_protection", true, false), targetAt(d, d.block.Body, "deletion_protection"))
	})
}

// checkBucketPrivate looks for what opens a bucket: AWS keeps new ones closed.
func checkBucketPrivate(m module, c *practiceCheck) {
	acl := func(d declaration) {
		if d.block.Body.Attributes["acl"] == nil {
			return
		}
		value, literal := stringAttribute(d.block.Body, "acl")
		status := practiceOK
		if !literal {
			status = practiceUnknown
		} else if strings.HasPrefix(value, "public-") {
			status = practiceImprove
		}
		c.add(status, targetAt(d, d.block.Body, "acl"))
	}
	m.managed("aws_s3_bucket", func(d declaration) {
		c.applies = true
		acl(d)
	})
	m.managed("aws_s3_bucket_acl", func(d declaration) {
		acl(d)
		for _, nested := range d.block.Body.Blocks {
			if nested.Type == "access_control_policy" {
				c.add(practiceUnknown, targetOf(d))
			}
		}
	})
	m.managed("aws_s3_bucket_public_access_block", func(d declaration) {
		for _, name := range []string{"block_public_acls", "block_public_policy", "ignore_public_acls", "restrict_public_buckets"} {
			// The provider's default is false: leaving one out turns it off.
			if status := flag(d.block.Body, name, true, false); status != practiceOK {
				c.add(status, targetAt(d, d.block.Body, name))
				return
			}
		}
		c.applies = true
	})
}

func checkBucketVersioning(m module, c *practiceCheck) {
	status := map[string]string{}
	unresolved := m.partial
	m.managed("aws_s3_bucket_versioning", func(d declaration) {
		result := practiceUnknown
		for _, nested := range d.block.Body.Blocks {
			if nested.Type != "versioning_configuration" {
				continue
			}
			if value, literal := stringAttribute(nested.Body, "status"); literal {
				result = practiceImprove
				if value == "Enabled" {
					result = practiceOK
				}
			}
		}
		matched := false
		if attr := d.block.Body.Attributes["bucket"]; attr != nil {
			for _, traversal := range attr.Expr.Variables() {
				id := referenceID(traversal)
				if index, exists := m.byID[id]; exists && m.decls[index].resource.Type == "aws_s3_bucket" {
					status[id] = result
					matched = true
				}
			}
		}
		// The bucket is named in a way that cannot be followed.
		unresolved = unresolved || !matched
	})
	m.managed("aws_s3_bucket", func(d declaration) {
		result, found := status[d.resource.ID]
		for _, nested := range d.block.Body.Blocks {
			if nested.Type == "versioning" {
				result, found = flag(nested.Body, "enabled", true, false), true
			}
		}
		if !found {
			result = practiceImprove
			if unresolved {
				result = practiceUnknown
			}
		}
		c.add(result, targetOf(d))
	})
}

// checkHTTPS reviews listeners that pass plain HTTP traffic to the servers.
func checkHTTPS(m module, c *practiceCheck) {
	m.managed("aws_lb_listener", func(d declaration) {
		body := d.block.Body
		target := targetAt(d, body, "protocol")
		if body.Attributes["protocol"] != nil {
			protocol, literal := stringAttribute(body, "protocol")
			if !literal {
				c.add(practiceUnknown, target)
				return
			}
			if protocol == "HTTPS" || protocol == "TLS" {
				c.applies = true
				return
			}
			if protocol != "HTTP" {
				return
			}
		}
		for _, action := range body.Blocks {
			if action.Type != "default_action" {
				continue
			}
			kind, literal := stringAttribute(action.Body, "type")
			switch {
			case !literal:
				c.add(practiceUnknown, target)
			case kind == "redirect":
				c.add(redirectsToHTTPS(action.Body), target)
			case kind != "fixed-response":
				c.add(practiceImprove, target)
			}
		}
	})
}

func redirectsToHTTPS(action *hclsyntax.Body) string {
	for _, nested := range action.Blocks {
		if nested.Type != "redirect" {
			continue
		}
		if nested.Body.Attributes["protocol"] == nil {
			return practiceImprove
		}
		protocol, literal := stringAttribute(nested.Body, "protocol")
		if literal && protocol == "HTTPS" {
			return practiceOK
		}
		if literal {
			return practiceImprove
		}
	}
	return practiceUnknown
}

func repeated(d declaration) bool {
	return d.block.Body.Attributes["count"] != nil || d.block.Body.Attributes["for_each"] != nil
}

// checkZones asks for subnets in at least two availability zones.
func checkZones(m module, c *practiceCheck) {
	zones := map[string]bool{}
	subnets := []PracticeTarget{}
	certain := !m.partial
	m.managed("aws_subnet", func(d declaration) {
		subnets = append(subnets, targetAt(d, d.block.Body, "availability_zone"))
		zone, literal := stringAttribute(d.block.Body, "availability_zone")
		if literal {
			zones[zone] = true
		}
		if repeated(d) {
			certain = false
		}
	})
	if len(subnets) == 0 {
		return
	}
	c.applies = true
	switch {
	case len(zones) > 1:
	case certain && (len(subnets) == 1 || len(zones) == 1 && m.allLiteralZones()):
		c.improve = subnets
	default:
		c.unknown = subnets
	}
}

func (m module) allLiteralZones() bool {
	all := true
	m.managed("aws_subnet", func(d declaration) {
		if _, literal := stringAttribute(d.block.Body, "availability_zone"); !literal {
			all = false
		}
	})
	return all
}

// checkVersions asks for a version constraint of the AWS provider.
func checkVersions(m module, c *practiceCheck) {
	uses := false
	for _, d := range m.decls {
		if (d.block.Type == "resource" || d.block.Type == "data") && strings.HasPrefix(d.resource.Type, "aws_") {
			uses = true
			break
		}
	}
	if !uses {
		return
	}
	c.applies = true
	missing := []PracticeTarget{}
	for _, settings := range m.settings {
		for _, nested := range settings.block.Body.Blocks {
			if nested.Type != "required_providers" {
				continue
			}
			attr := nested.Body.Attributes["aws"]
			if attr == nil {
				continue
			}
			if hasVersion(attr.Expr) {
				return
			}
			missing = append(missing, PracticeTarget{File: settings.file, Line: attr.NameRange.Start.Line})
		}
	}
	if len(missing) == 0 {
		// The block does not exist yet, so there is no line to point at.
		c.status = practiceImprove
		if m.partial {
			c.status = practiceUnknown
		}
		return
	}
	c.improve = missing
}

func hasVersion(expr hclsyntax.Expression) bool {
	// Before Terraform 0.13 the version was the value itself.
	if value, literal := literalValue(expr); literal {
		return value != ""
	}
	object, ok := expr.(*hclsyntax.ObjectConsExpr)
	if !ok {
		return false
	}
	for _, item := range object.Items {
		key, diagnostics := item.KeyExpr.Value(nil)
		if diagnostics.HasErrors() || !key.IsKnown() || key.IsNull() || key.Type().FriendlyName() != "string" || key.AsString() != "version" {
			continue
		}
		value, literal := literalValue(item.ValueExpr)
		return literal && value != ""
	}
	return false
}

// billed are common resources AWS charges for, where a tag tells what for.
var billed = map[string]bool{
	"aws_db_instance": true, "aws_dynamodb_table": true, "aws_ebs_volume": true,
	"aws_ecs_service": true, "aws_efs_file_system": true, "aws_eks_cluster": true,
	"aws_elasticache_cluster": true, "aws_instance": true, "aws_lambda_function": true,
	"aws_lb": true, "aws_nat_gateway": true, "aws_rds_cluster": true, "aws_s3_bucket": true,
}

func checkTags(m module, c *practiceCheck) {
	byDefault := false
	for _, d := range m.decls {
		if !isAWSProvider(d) {
			continue
		}
		for _, nested := range d.block.Body.Blocks {
			byDefault = byDefault || nested.Type == "default_tags" && hasTags(nested.Body)
		}
	}
	for _, d := range m.decls {
		if d.block.Type != "resource" || !billed[d.resource.Type] {
			continue
		}
		status := practiceOK
		if !byDefault && !hasTags(d.block.Body) {
			status = practiceImprove
		}
		c.add(status, targetAt(d, d.block.Body, "tags"))
	}
}

func hasTags(body *hclsyntax.Body) bool {
	attr := body.Attributes["tags"]
	if attr == nil {
		return false
	}
	object, literal := attr.Expr.(*hclsyntax.ObjectConsExpr)
	return !literal || len(object.Items) > 0
}

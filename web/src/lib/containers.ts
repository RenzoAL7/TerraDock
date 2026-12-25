/** The types the diagram draws as containers: networks, and their subnets. */
const networks = ["aws_vpc", "oci_core_vcn"];
const subnets = ["aws_subnet", "oci_core_subnet"];

export const isNetworkType = (type: string) => networks.includes(type);
export const isSubnetType = (type: string) => subnets.includes(type);

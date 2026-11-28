# shellcheck shell=bash
# Every `terraform output` call loads the whole state, which takes seconds on a
# full deployment. The deployment scripts read all outputs with one call and
# look the values up locally. Load again after an apply: the cache is a
# snapshot of the state at load time.

TF_OUTPUTS_JSON="{}"
# First stderr line of the last failed load, for the scripts' error messages.
# Terraform writes errors there, never output values.
TF_OUTPUTS_ERROR=""

# tf_outputs_load [terraform global options, e.g. -chdir=DIR]
# Without state or outputs every lookup fails, as `terraform output -raw` does.
tf_outputs_load() {
    local stderr_file
    if ! command -v node >/dev/null 2>&1; then
        echo "Error: node is required to read the Terraform outputs; install Node.js 22 or later." >&2
        exit 1
    fi
    stderr_file="$(mktemp "${TMPDIR:-/tmp}/aidlc-tf-outputs.XXXXXX")"
    TF_OUTPUTS_ERROR=""
    if ! TF_OUTPUTS_JSON="$(terraform "$@" output -json 2>"$stderr_file")"; then
        TF_OUTPUTS_JSON=""
        TF_OUTPUTS_ERROR="$(grep -m 1 -v '^[[:space:]]*$' "$stderr_file" || true)"
    fi
    rm -f "$stderr_file"
    [[ -n "$TF_OUTPUTS_JSON" ]] || TF_OUTPUTS_JSON="{}"
}

# Prints the failed load's first stderr line, if any, as a hint after an error.
tf_outputs_error_hint() {
    [[ -z "$TF_OUTPUTS_ERROR" ]] || printf '  terraform output: %s\n' "$TF_OUTPUTS_ERROR" >&2
}

# tf_output_value NAME [raw|json]
# raw (default) prints a string, number or bool like `terraform output -raw`
# and fails for a missing, null or structured output. json prints the value
# like `terraform output -json NAME` and fails only when it is missing.
tf_output_value() {
    printf '%s' "$TF_OUTPUTS_JSON" | node -e '
      const [name, mode] = process.argv.slice(1);
      let input = "";
      process.stdin.on("data", (chunk) => (input += chunk)).on("end", () => {
        let outputs;
        try {
          outputs = JSON.parse(input);
        } catch {
          process.exit(1);
        }
        if (!outputs || !Object.hasOwn(outputs, name)) process.exit(1);
        const { value } = outputs[name];
        if (mode === "json") {
          process.stdout.write(JSON.stringify(value));
          return;
        }
        if (value === null || value === undefined || typeof value === "object") process.exit(1);
        process.stdout.write(String(value));
      });
    ' "$1" "${2:-raw}"
}

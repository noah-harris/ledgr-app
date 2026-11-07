import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Autocomplete, Box, Button, Stack, TextField, Typography } from "@mui/material";
import { apiError, fetchApi, fetchJson } from "../../Api";
import { queryClient, queryKeys } from "../../query";
import type { MerchantCategoryCode, OrganizationView } from "../../types";

const NONE: MerchantCategoryCode[] = [];

// The networks describe the same code differently; the first one present is used
const describe = (m: MerchantCategoryCode) =>
  m.UsdaDescription ?? m.IsoDescription ?? m.StripeDescription ?? m.VisaDescription ?? m.MastercardDescription ?? m.AmexDescription ?? m.RangeDescription ?? "";

export default function CreateOrganizationPage() {
  const { data: mccs = NONE } = useQuery({ queryKey: queryKeys.mccs, queryFn: () => fetchJson<MerchantCategoryCode[]>("/mccs") });
  const [name, setName] = useState("");
  const [mcc, setMcc] = useState<MerchantCategoryCode | null>(null);
  const [error, setError] = useState("");
  const [created, setCreated] = useState("");
  const [saving, setSaving] = useState(false);
  const ready = !!(name.trim() && mcc);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    try {
      const res = await fetchApi("/organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ OrganizationName: name, Mcc: mcc?.Mcc }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      const organization: OrganizationView = await res.json();
      await queryClient.invalidateQueries({ queryKey: queryKeys.organizations });
      await queryClient.invalidateQueries({ queryKey: queryKeys.payees });
      setCreated(organization.OrganizationName);
      setName("");
      setMcc(null);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Box component="form" onSubmit={submit} sx={{ maxWidth: 560, p: 2 }}>
      <Typography variant="h5" sx={{ mb: 2 }}>Create organization</Typography>
      <Stack spacing={2}>
        {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}
        {created && <Alert severity="success" onClose={() => setCreated("")}>Created {created}. It's now in the organization and payee lists.</Alert>}

        <TextField required label="Organization name" value={name} onChange={(e) => setName(e.target.value)}
          slotProps={{ htmlInput: { maxLength: 200 } }} helperText="Saved in capitals, like your other organizations" />

        <Autocomplete
          options={mccs}
          value={mcc}
          onChange={(_, picked) => setMcc(picked)}
          getOptionLabel={(m) => `${m.Mcc} ${describe(m)}`}
          isOptionEqualToValue={(a, b) => a.Mcc === b.Mcc}
          autoHighlight
          renderInput={(params) => (
            <TextField {...params} required label="Merchant category" placeholder="Search by code or description…"
              helperText="The 4-digit MCC on card statements, e.g. 5411 for groceries" />
          )}
        />

        <Box>
          <Button type="submit" variant="contained" disabled={!ready || saving}>{saving ? "Creating…" : "Create organization"}</Button>
        </Box>
      </Stack>
    </Box>
  );
}

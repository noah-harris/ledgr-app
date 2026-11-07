import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Alert, Box, Button, Stack, TextField, Typography } from "@mui/material";
import { apiError, fetchApi } from "../../Api";
import { queryClient, queryKeys } from "../../query";
import type { Contact } from "../../types";

type Form = { FirstName: string; LastName: string; Email: string; Phone: string; Address: string; Relationship: string };

const EMPTY: Form = { FirstName: "", LastName: "", Email: "", Phone: "", Address: "", Relationship: "" };

export default function CreateContactPage() {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [created, setCreated] = useState("");
  const [saving, setSaving] = useState(false);
  const ready = !!(form.FirstName.trim() && form.LastName.trim());

  const set = (key: keyof Form) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    try {
      const res = await fetchApi("/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Blank optional fields go as null so they aren't stored as empty text
        body: JSON.stringify(Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null]))),
      });
      if (!res.ok) throw new Error(await apiError(res));
      const contact: Contact = await res.json();
      await queryClient.invalidateQueries({ queryKey: queryKeys.payees });
      setCreated(`${contact.FirstName} ${contact.LastName}`);
      setForm(EMPTY);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Box component="form" onSubmit={submit} sx={{ maxWidth: 560, p: 2 }}>
      <Typography variant="h5" sx={{ mb: 2 }}>Create contact</Typography>
      <Stack spacing={2}>
        {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}
        {created && <Alert severity="success" onClose={() => setCreated("")}>Created {created}. They're now in the payee list.</Alert>}

        <Stack direction="row" spacing={2}>
          <TextField required fullWidth label="First name" value={form.FirstName} onChange={set("FirstName")} slotProps={{ htmlInput: { maxLength: 100 } }} />
          <TextField required fullWidth label="Last name" value={form.LastName} onChange={set("LastName")} slotProps={{ htmlInput: { maxLength: 100 } }} />
        </Stack>

        <TextField type="email" label="Email" value={form.Email} onChange={set("Email")} slotProps={{ htmlInput: { maxLength: 320 } }} />

        <TextField type="tel" label="Phone" value={form.Phone} onChange={set("Phone")} placeholder="(919) 555-1234"
          helperText="10 digits, or 11 with the country code" />

        <TextField multiline minRows={2} label="Address" value={form.Address} onChange={set("Address")} slotProps={{ htmlInput: { maxLength: 1000 } }} />

        <TextField label="Relationship" value={form.Relationship} onChange={set("Relationship")} placeholder="e.g. Friend, Landlord"
          slotProps={{ htmlInput: { maxLength: 200 } }} helperText="Names, address and relationship are saved in capitals, like your other contacts" />

        <Box>
          <Button type="submit" variant="contained" disabled={!ready || saving}>{saving ? "Creating…" : "Create contact"}</Button>
        </Box>
      </Stack>
    </Box>
  );
}

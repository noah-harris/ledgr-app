import { useMemo, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Alert, Autocomplete, Box, Button, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { fetchApi, fetchJson } from "../../Api";
import { queryClient, queryKeys } from "../../query";
import { useFiles } from "../../hooks";
import { title } from "../../lib";
import type { AccountSubType, AccountType, AccountView, Currency, FileView, OrganizationView } from "../../types";

const NONE: never[] = [];

type Form = {
  idAccountType: string;
  idAccountSubType: string;
  organization: OrganizationView | null;
  idCurrency: string;
  idImage: string;
  AccountName: string;
  StartDate: string;
  LoginPage: string;
};

const EMPTY: Form = { idAccountType: "", idAccountSubType: "", organization: null, idCurrency: "", idImage: "", AccountName: "", StartDate: "", LoginPage: "" };

// The API's error body, or the status when there isn't one
async function errorOf(res: Response) {
  const detail = (await res.json().catch(() => null))?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((d: { msg: string }) => d.msg).join("; ");
  return `${res.status} ${res.statusText}`;
}

export default function CreateAccountPage() {
  const navigate = useNavigate();
  const { data: accountTypes = NONE } = useQuery({ queryKey: queryKeys.accountTypes, queryFn: () => fetchJson<AccountType[]>("/account/types") });
  const { data: subtypes = NONE } = useQuery({ queryKey: queryKeys.accountSubtypes, queryFn: () => fetchJson<AccountSubType[]>("/account/subtypes") });
  const { data: organizations = NONE } = useQuery({ queryKey: queryKeys.organizations, queryFn: () => fetchJson<OrganizationView[]>("/organizations") });
  const { data: currencies = NONE } = useQuery({ queryKey: queryKeys.currencies, queryFn: () => fetchJson<Currency[]>("/currencies") });
  const { files } = useFiles();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const sortedTypes = useMemo(() => [...accountTypes].sort((a, b) => a.AccountTypeName.localeCompare(b.AccountTypeName)), [accountTypes]);
  const typeSubtypes = useMemo(
    () => subtypes.filter((s) => s.idAccountType === form.idAccountType).sort((a, b) => a.AccountSubTypeName.localeCompare(b.AccountSubTypeName)),
    [subtypes, form.idAccountType],
  );
  const sortedOrganizations = useMemo(() => [...organizations].sort((a, b) => a.OrganizationName.localeCompare(b.OrganizationName)), [organizations]);
  const images = useMemo(() => (files as unknown as FileView[]).filter((f) => f.AllowAccountImage), [files]);
  // With only one currency there's nothing to choose
  const idCurrency = form.idCurrency || (currencies.length === 1 ? currencies[0].idCurrency : "");
  const subtype = typeSubtypes.find((s) => s.idAccountSubType === form.idAccountSubType);
  const ready = !!(form.idAccountSubType && form.organization && idCurrency && form.AccountName.trim() && form.StartDate);

  const set = (key: keyof Form) => (e: ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  function uploadImage() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const body = new FormData();
      body.append("file", file);
      setUploading(true);
      try {
        const res = await fetchApi("/account/image", { method: "POST", body });
        if (!res.ok) throw new Error(await errorOf(res));
        const { idFile } = await res.json();
        await queryClient.invalidateQueries({ queryKey: queryKeys.files });
        setForm((f) => ({ ...f, idImage: idFile }));
        setError("");
      } catch (e) {
        setError(`Couldn't upload the image: ${(e as Error).message}`);
      } finally {
        setUploading(false);
      }
    };
    input.click();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    try {
      const res = await fetchApi("/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idAccountSubType: form.idAccountSubType,
          idOrganization: form.organization!.idOrganization,
          idCurrency,
          idImage: form.idImage || null,
          AccountName: form.AccountName,
          StartDate: form.StartDate,
          LoginPage: form.LoginPage || null,
        }),
      });
      if (!res.ok) throw new Error(await errorOf(res));
      const account: AccountView = await res.json();
      await queryClient.invalidateQueries({ queryKey: queryKeys.accounts });
      navigate(`/accounts/${account.idAccount}`);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <Box component="form" onSubmit={submit} sx={{ maxWidth: 560, p: 2 }}>
      <Typography variant="h5" sx={{ mb: 2 }}>Create account</Typography>
      <Stack spacing={2}>
        {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}

        <TextField select required label="Account type" value={form.idAccountType}
          onChange={(e) => setForm((f) => ({ ...f, idAccountType: e.target.value, idAccountSubType: "" }))}>
          {sortedTypes.map((t) => <MenuItem key={t.idAccountType} value={t.idAccountType}>{title(t.AccountTypeName)}</MenuItem>)}
        </TextField>

        <TextField select required label="Account subtype" value={form.idAccountSubType} onChange={set("idAccountSubType")}
          disabled={!form.idAccountType} helperText={subtype?.Description ?? (form.idAccountType ? "" : "Pick the account type first")}>
          {typeSubtypes.map((s) => <MenuItem key={s.idAccountSubType} value={s.idAccountSubType}>{title(s.AccountSubTypeName)}</MenuItem>)}
        </TextField>

        <Autocomplete
          options={sortedOrganizations}
          value={form.organization}
          onChange={(_, organization) => setForm((f) => ({ ...f, organization }))}
          getOptionLabel={(o) => o.OrganizationName}
          isOptionEqualToValue={(a, b) => a.idOrganization === b.idOrganization}
          autoHighlight
          renderInput={(params) => <TextField {...params} required label="Organization" placeholder="Search…" />}
        />

        <TextField required label="Account name" value={form.AccountName} onChange={set("AccountName")}
          slotProps={{ htmlInput: { maxLength: 200 } }} helperText="Usually the account or card number, or the username" />

        <TextField required type="date" label="Statements start on" value={form.StartDate} onChange={set("StartDate")}
          slotProps={{ inputLabel: { shrink: true } }} helperText="The first day of the earliest statement you'll load for this account" />

        <TextField select required label="Currency" value={idCurrency} onChange={set("idCurrency")}>
          {currencies.map((c) => <MenuItem key={c.idCurrency} value={c.idCurrency}>{c.Symbol} {title(c.CurrencyNamePlural)}</MenuItem>)}
        </TextField>

        <TextField type="url" label="Login page" value={form.LoginPage} onChange={set("LoginPage")} placeholder="https://" />

        <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
          <TextField select fullWidth label="Image (optional)" value={form.idImage} onChange={set("idImage")}
            helperText={images.length ? "Files allowed as account images" : "No files are allowed as account images yet"}>
            <MenuItem value=""><em>None</em></MenuItem>
            {images.map((f) => <MenuItem key={f.idFile} value={f.idFile}>{f.FullFileName ?? f.FileName}</MenuItem>)}
          </TextField>
          <Button variant="outlined" onClick={uploadImage} disabled={uploading} sx={{ height: 56, whiteSpace: "nowrap" }}>
            {uploading ? "Uploading…" : "Upload…"}
          </Button>
        </Stack>

        <Box>
          <Button type="submit" variant="contained" disabled={!ready || saving}>{saving ? "Creating…" : "Create account"}</Button>
        </Box>
      </Stack>
    </Box>
  );
}

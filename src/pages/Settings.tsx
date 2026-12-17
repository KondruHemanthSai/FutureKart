import { useCallback, useEffect, useState } from "react";
import { authApi, businessApi, getStoredSession, hasPermission, teamApi } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { profileSchema } from "@/lib/validations/profile";
import { Building2, Shield, MapPin, UserCheck, Plus, KeyRound, MailCheck, Trash2, Edit } from "lucide-react";

const ROLES = [
  { value: "ADMIN", label: "Admin", summary: "Full ERP access including users, business, branches & settings" },
  { value: "MANAGER", label: "Manager", summary: "Operations, inventory, billing, customers, suppliers & analytics" },
  { value: "ACCOUNTANT", label: "Accountant", summary: "Billing, ledgers, customer/supplier balances & analytics" },
  { value: "WAREHOUSE_STAFF", label: "Warehouse Staff", summary: "Inventory adjustments, stock-in/out & order fulfillment" },
  { value: "DRIVER", label: "Driver", summary: "View assigned deliveries & logistics status updates" },
];

const EMPTY_BRANCH = {
  code: "",
  name: "",
  branch_type: "STORE",
  phone: "",
  email: "",
  address: "",
  city: "",
  state: "",
  postal_code: "",
  gstin: "",
  is_headquarters: false,
};

const Settings = () => {
  const sessionUser = getStoredSession()?.user;
  const canEditBusiness = hasPermission("business:edit");
  const canManageBranches = hasPermission("branches:manage");
  const canManageUsers = hasPermission("users:manage") || sessionUser?.role === "MANAGER";

  // Profile & Security state
  const [profile, setProfile] = useState({ full_name: "", business_name: "", email: "" });
  const [savingProfile, setSavingProfile] = useState(false);
  const [passwords, setPasswords] = useState({ current_password: "", new_password: "" });
  const [changingPass, setChangingPass] = useState(false);
  const [verifyTokenInput, setVerifyTokenInput] = useState("");
  const [emailVerified, setEmailVerified] = useState<boolean>(Boolean(sessionUser?.email_verified ?? true));
  const [sessions, setSessions] = useState<any[]>([]);

  // Business state
  const [business, setBusiness] = useState<any>({
    company_name: "",
    legal_name: "",
    tagline: "",
    logo_url: "",
    brand_color: "#6366f1",
    email: "",
    phone: "",
    website: "",
    address_line1: "",
    address_line2: "",
    city: "",
    state: "",
    postal_code: "",
    country: "India",
    gstin: "",
    pan: "",
    bank_account_name: "",
    bank_name: "",
    bank_account_number: "",
    bank_ifsc: "",
    upi_id: "",
    financial_year: "2026-27",
    fy_start_month: 4,
    currency_code: "INR",
    currency_symbol: "₹",
    timezone: "Asia/Kolkata",
    invoice_prefix: "FK",
  });
  const [savingBusiness, setSavingBusiness] = useState(false);

  // Branches state
  const [branches, setBranches] = useState<any[]>([]);
  const [branchDialogOpen, setBranchDialogOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<any>(null);
  const [branchForm, setBranchForm] = useState(EMPTY_BRANCH);

  // Team & RBAC state
  const [users, setUsers] = useState<any[]>([]);
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [inviteDriver, setInviteDriver] = useState(true);
  const [invitationUrl, setInvitationUrl] = useState("");
  const [editingTeamUser, setEditingTeamUser] = useState<any>(null);
  const [userForm, setUserForm] = useState({ email: "", password: "", full_name: "", role: "MANAGER", branch_id: "" });
  const [branchAssignOpen, setBranchAssignOpen] = useState(false);
  const [assignTargetUser, setAssignTargetUser] = useState<any>(null);
  const [assignRows, setAssignRows] = useState<Array<{ branch_id: string; branch_role: string }>>([]);

  const loadAll = useCallback(async () => {
    try {
      const [prof, meRes, sess, biz, br] = await Promise.all([
        authApi.getProfile(),
        authApi.me(),
        authApi.getSessions().catch(() => []),
        businessApi.getBusiness().catch(() => null),
        businessApi.getBranches().catch(() => []),
      ]);
      setProfile({
        full_name: prof.full_name || "",
        business_name: prof.business_name || "",
        email: prof.email || "",
      });
      setEmailVerified(Boolean(meRes.user.email_verified));
      setSessions(sess);
      if (biz) setBusiness((prev: any) => ({ ...prev, ...biz }));
      setBranches(br);

      if (canManageUsers) {
        const teamList = await teamApi.getUsers().catch(() => []);
        setUsers(teamList);
      }
    } catch (err) {
      console.error("Failed loading settings:", err);
    }
  }, [canManageUsers]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveProfile = async () => {
    const validation = profileSchema.safeParse(profile);
    if (!validation.success) {
      toast.error(validation.error.errors[0].message);
      return;
    }
    setSavingProfile(true);
    try {
      await authApi.updateProfile({
        full_name: validation.data.full_name,
        business_name: validation.data.business_name,
      });
      toast.success("Profile updated");
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPass(true);
    try {
      const res = await authApi.changePassword(passwords.current_password, passwords.new_password);
      toast.success(res.message);
      setPasswords({ current_password: "", new_password: "" });
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setChangingPass(false);
    }
  };

  const handleRequestVerify = async () => {
    try {
      const res = await authApi.requestEmailVerification();
      if (res.dev_verification_token) {
        setVerifyTokenInput(res.dev_verification_token);
        toast.success("Verification token prefilled for local verification.");
      } else {
        toast.success(res.message);
      }
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleConfirmVerify = async () => {
    if (!verifyTokenInput.trim()) return;
    try {
      await authApi.verifyEmail(verifyTokenInput.trim());
      setEmailVerified(true);
      setVerifyTokenInput("");
      toast.success("Email verified successfully!");
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      toast.error("Logo file should be under 512 KB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setBusiness((prev: any) => ({ ...prev, logo_url: String(reader.result || "") }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBusiness(true);
    try {
      const updated = await businessApi.updateBusiness({
        ...business,
        fy_start_month: Number(business.fy_start_month || 4),
      });
      setBusiness(updated);
      toast.success("Business & tax settings saved");
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSavingBusiness(false);
    }
  };

  const openBranchModal = (b?: any) => {
    if (b) {
      setEditingBranch(b);
      setBranchForm({
        code: b.code || "",
        name: b.name || "",
        branch_type: b.branch_type || "STORE",
        phone: b.phone || "",
        email: b.email || "",
        address: b.address || "",
        city: b.city || "",
        state: b.state || "",
        postal_code: b.postal_code || "",
        gstin: b.gstin || "",
        is_headquarters: Boolean(b.is_headquarters),
      });
    } else {
      setEditingBranch(null);
      setBranchForm(EMPTY_BRANCH);
    }
    setBranchDialogOpen(true);
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingBranch) {
        await businessApi.updateBranch(editingBranch.id, branchForm);
        toast.success("Branch updated");
      } else {
        await businessApi.createBranch(branchForm);
        toast.success("Branch created");
      }
      setBranchDialogOpen(false);
      setBranches(await businessApi.getBranches());
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const openTeamModal = (u?: any) => {
    if (u) {
      setEditingTeamUser(u);
      setUserForm({
        email: u.email,
        password: "",
        full_name: u.full_name || "",
        role: u.role || "MANAGER",
        branch_id: u.branch_id || "",
      });
    } else {
      setEditingTeamUser(null);
      setUserForm({
        email: "",
        password: "",
        full_name: "",
        role: "MANAGER",
        branch_id: branches[0]?.id || "",
      });
    }
    setUserDialogOpen(true);
  };

  const handleSaveTeamUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingTeamUser) {
        await teamApi.updateUser(editingTeamUser.id, {
          full_name: userForm.full_name,
          role: userForm.role,
          branch_id: userForm.branch_id || null,
        });
        toast.success("User role & branch updated");
      } else {
        const invite = userForm.role === "DRIVER" && inviteDriver;
        const created = await teamApi.createUser({
          email: userForm.email,
          password: invite ? undefined : userForm.password,
          full_name: userForm.full_name,
          role: userForm.role,
          branch_id: userForm.branch_id || null,
          invite,
        });
        if (invite && created.invitation_token) {
          setInvitationUrl(new URL(`/auth#driver-invite=${encodeURIComponent(created.invitation_token)}`, window.location.origin).href);
        } else {
          toast.success("Team user created");
        }
      }
      setUserDialogOpen(false);
      setUsers(await teamApi.getUsers());
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const openBranchAssign = (u: any) => {
    setAssignTargetUser(u);
    const existing = (u.branch_assignments || []).map((a: any) => ({
      branch_id: a.branch_id,
      branch_role: a.branch_role,
    }));
    setAssignRows(existing);
    setBranchAssignOpen(true);
  };

  const handleSaveBranchAssign = async () => {
    if (!assignTargetUser) return;
    try {
      await teamApi.assignBranches(assignTargetUser.id, assignRows);
      toast.success("Branch-specific roles saved");
      setBranchAssignOpen(false);
      setUsers(await teamApi.getUsers());
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Settings & Administration</h1>
          <p className="text-muted-foreground">Account security, company profile, GSTIN/bank config, branches & RBAC roles</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{sessionUser?.role || "ADMIN"}</Badge>
          <Badge variant={emailVerified ? "default" : "secondary"}>
            {emailVerified ? "Email Verified" : "Email Unverified"}
          </Badge>
        </div>
      </div>

      <Tabs defaultValue="profile" className="space-y-6">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="profile" className="gap-2"><KeyRound className="h-4 w-4" /> Profile & Security</TabsTrigger>
          <TabsTrigger value="business" className="gap-2"><Building2 className="h-4 w-4" /> Business & Tax</TabsTrigger>
          <TabsTrigger value="branches" className="gap-2"><MapPin className="h-4 w-4" /> Branches ({branches.length})</TabsTrigger>
          {canManageUsers && (
            <TabsTrigger value="team" className="gap-2"><Shield className="h-4 w-4" /> Team & RBAC ({users.length})</TabsTrigger>
          )}
        </TabsList>

        {/* TAB 1: PROFILE & SECURITY */}
        <TabsContent value="profile" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Profile Information</CardTitle>
                <CardDescription>Personal details and verification status</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="full_name">Full Name</Label>
                  <Input id="full_name" value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="business_name">Display Business Name</Label>
                  <Input id="business_name" value={profile.business_name} onChange={(e) => setProfile({ ...profile, business_name: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" value={profile.email} disabled className="bg-muted" />
                </div>
                <Button onClick={handleSaveProfile} disabled={savingProfile}>
                  {savingProfile ? "Saving..." : "Save Profile"}
                </Button>

                {!emailVerified && (
                  <div className="pt-4 border-t space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium flex items-center gap-1.5">
                        <MailCheck className="h-4 w-4 text-amber-500" /> Verify Email Address
                      </span>
                      <Button size="sm" variant="outline" onClick={handleRequestVerify}>
                        Generate Token
                      </Button>
                    </div>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Paste verification token"
                        value={verifyTokenInput}
                        onChange={(e) => setVerifyTokenInput(e.target.value)}
                      />
                      <Button size="sm" onClick={handleConfirmVerify}>Verify</Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Change Password</CardTitle>
                <CardDescription>Update your account password using BCrypt protection</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="curPass">Current Password</Label>
                    <Input
                      id="curPass"
                      type="password"
                      required
                      value={passwords.current_password}
                      onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="newPass">New Password (min 6 chars)</Label>
                    <Input
                      id="newPass"
                      type="password"
                      minLength={6}
                      required
                      value={passwords.new_password}
                      onChange={(e) => setPasswords({ ...passwords, new_password: e.target.value })}
                    />
                  </div>
                  <Button type="submit" disabled={changingPass}>
                    {changingPass ? "Updating..." : "Update Password"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Active Refresh Sessions</CardTitle>
                <CardDescription>Manage signed-in devices using 2h access + 14d rotating refresh tokens</CardDescription>
              </div>
              <Button variant="destructive" size="sm" onClick={() => authApi.signOut(true).then(() => window.location.reload())}>
                Sign Out All Devices
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Client / User Agent</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="text-xs max-w-xs truncate">{s.user_agent}</TableCell>
                      <TableCell className="text-xs">{String(s.created_at).slice(0, 19).replace("T", " ")}</TableCell>
                      <TableCell className="text-xs">{String(s.expires_at).slice(0, 10)}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            await authApi.revokeSession(s.id);
                            setSessions((prev) => prev.filter((x) => x.id !== s.id));
                            toast.success("Session revoked");
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {sessions.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground py-4">No active sessions found</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: BUSINESS & TAX PROFILE */}
        <TabsContent value="business">
          <form onSubmit={handleSaveBusiness} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Company Branding, Address & Tax Configuration</CardTitle>
                <CardDescription>GSTIN, PAN, bank account, financial year, currency & timezone settings</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 border rounded-xl bg-muted/40">
                  <div className="w-16 h-16 rounded-xl border bg-background flex items-center justify-center overflow-hidden shrink-0">
                    {business.logo_url ? (
                      <img src={business.logo_url} alt="Company Logo" className="w-full h-full object-contain" />
                    ) : (
                      <Building2 className="h-8 w-8 text-muted-foreground" />
                    )}
                  </div>
                  <div className="space-y-2 flex-1">
                    <Label>Company Logo & Brand Color</Label>
                    <div className="flex flex-wrap gap-2 items-center">
                      <Input type="file" accept="image/*" className="max-w-xs" onChange={handleLogoUpload} disabled={!canEditBusiness} />
                      <Input
                        type="color"
                        className="w-14 h-9 p-1 cursor-pointer"
                        value={business.brand_color || "#6366f1"}
                        onChange={(e) => setBusiness({ ...business, brand_color: e.target.value })}
                        disabled={!canEditBusiness}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>Company Name *</Label>
                    <Input required disabled={!canEditBusiness} value={business.company_name || ""} onChange={(e) => setBusiness({ ...business, company_name: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Legal Name</Label>
                    <Input disabled={!canEditBusiness} value={business.legal_name || ""} onChange={(e) => setBusiness({ ...business, legal_name: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Tagline</Label>
                    <Input disabled={!canEditBusiness} value={business.tagline || ""} onChange={(e) => setBusiness({ ...business, tagline: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Business Email</Label>
                    <Input type="email" disabled={!canEditBusiness} value={business.email || ""} onChange={(e) => setBusiness({ ...business, email: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Phone</Label>
                    <Input disabled={!canEditBusiness} value={business.phone || ""} onChange={(e) => setBusiness({ ...business, phone: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Website</Label>
                    <Input disabled={!canEditBusiness} value={business.website || ""} onChange={(e) => setBusiness({ ...business, website: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>GSTIN</Label>
                    <Input placeholder="27AAPFU0939F1ZV" disabled={!canEditBusiness} value={business.gstin || ""} onChange={(e) => setBusiness({ ...business, gstin: e.target.value.toUpperCase() })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>PAN</Label>
                    <Input placeholder="AAPFU0939F" disabled={!canEditBusiness} value={business.pan || ""} onChange={(e) => setBusiness({ ...business, pan: e.target.value.toUpperCase() })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Invoice Prefix</Label>
                    <Input disabled={!canEditBusiness} value={business.invoice_prefix || "FK"} onChange={(e) => setBusiness({ ...business, invoice_prefix: e.target.value.toUpperCase() })} />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 border-t pt-4">
                  <div className="space-y-1.5 md:col-span-2">
                    <Label>Address Line 1</Label>
                    <Input disabled={!canEditBusiness} value={business.address_line1 || ""} onChange={(e) => setBusiness({ ...business, address_line1: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>City</Label>
                    <Input disabled={!canEditBusiness} value={business.city || ""} onChange={(e) => setBusiness({ ...business, city: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>State / Postal Code</Label>
                    <div className="flex gap-2">
                      <Input placeholder="State" disabled={!canEditBusiness} value={business.state || ""} onChange={(e) => setBusiness({ ...business, state: e.target.value })} />
                      <Input placeholder="PIN" disabled={!canEditBusiness} value={business.postal_code || ""} onChange={(e) => setBusiness({ ...business, postal_code: e.target.value })} />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-5 gap-4 border-t pt-4">
                  <div className="space-y-1.5">
                    <Label>Bank Account Name</Label>
                    <Input disabled={!canEditBusiness} value={business.bank_account_name || ""} onChange={(e) => setBusiness({ ...business, bank_account_name: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Bank Name</Label>
                    <Input disabled={!canEditBusiness} value={business.bank_name || ""} onChange={(e) => setBusiness({ ...business, bank_name: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Account Number</Label>
                    <Input disabled={!canEditBusiness} value={business.bank_account_number || ""} onChange={(e) => setBusiness({ ...business, bank_account_number: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>IFSC Code</Label>
                    <Input disabled={!canEditBusiness} value={business.bank_ifsc || ""} onChange={(e) => setBusiness({ ...business, bank_ifsc: e.target.value.toUpperCase() })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>UPI ID</Label>
                    <Input disabled={!canEditBusiness} value={business.upi_id || ""} onChange={(e) => setBusiness({ ...business, upi_id: e.target.value })} />
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 border-t pt-4">
                  <div className="space-y-1.5">
                    <Label>Financial Year</Label>
                    <Select disabled={!canEditBusiness} value={business.financial_year || "2026-27"} onValueChange={(v) => setBusiness({ ...business, financial_year: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="2025-26">2025-26</SelectItem>
                        <SelectItem value="2026-27">2026-27</SelectItem>
                        <SelectItem value="2027-28">2027-28</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>FY Start Month</Label>
                    <Select disabled={!canEditBusiness} value={String(business.fy_start_month || 4)} onValueChange={(v) => setBusiness({ ...business, fy_start_month: Number(v) })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="4">April (India FY)</SelectItem>
                        <SelectItem value="1">January (Calendar)</SelectItem>
                        <SelectItem value="7">July</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Currency</Label>
                    <Select
                      disabled={!canEditBusiness}
                      value={business.currency_code || "INR"}
                      onValueChange={(v) => {
                        const sym = v === "USD" ? "$" : v === "EUR" ? "€" : v === "GBP" ? "£" : "₹";
                        setBusiness({ ...business, currency_code: v, currency_symbol: sym });
                      }}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="INR">INR (₹)</SelectItem>
                        <SelectItem value="USD">USD ($)</SelectItem>
                        <SelectItem value="EUR">EUR (€)</SelectItem>
                        <SelectItem value="GBP">GBP (£)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Timezone</Label>
                    <Select disabled={!canEditBusiness} value={business.timezone || "Asia/Kolkata"} onValueChange={(v) => setBusiness({ ...business, timezone: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Asia/Kolkata">Asia/Kolkata (IST)</SelectItem>
                        <SelectItem value="UTC">UTC</SelectItem>
                        <SelectItem value="America/New_York">America/New_York</SelectItem>
                        <SelectItem value="Europe/London">Europe/London</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {canEditBusiness && (
                  <Button type="submit" disabled={savingBusiness}>
                    {savingBusiness ? "Saving..." : "Save Business Configuration"}
                  </Button>
                )}
              </CardContent>
            </Card>
          </form>
        </TabsContent>

        {/* TAB 3: BRANCHES */}
        <TabsContent value="branches">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Company Branches & Warehouses</CardTitle>
                <CardDescription>Manage multi-branch locations and GSTINs</CardDescription>
              </div>
              {canManageBranches && (
                <Button onClick={() => openBranchModal()} className="gap-2">
                  <Plus className="h-4 w-4" /> Add Branch
                </Button>
              )}
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Status</TableHead>
                    {canManageBranches && <TableHead className="text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {branches.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-mono text-xs">{b.code}</TableCell>
                      <TableCell className="font-medium">
                        {b.name} {b.is_headquarters && <Badge className="ml-1">HQ</Badge>}
                      </TableCell>
                      <TableCell><Badge variant="outline">{b.branch_type}</Badge></TableCell>
                      <TableCell className="text-xs text-muted-foreground">{[b.city, b.state].filter(Boolean).join(", ") || "—"}</TableCell>
                      <TableCell>
                        <Badge variant={b.is_active ? "default" : "secondary"}>{b.is_active ? "Active" : "Inactive"}</Badge>
                      </TableCell>
                      {canManageBranches && (
                        <TableCell className="text-right space-x-1">
                          <Button size="sm" variant="ghost" onClick={() => openBranchModal(b)}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          {!b.is_headquarters && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={async () => {
                                await businessApi.toggleBranchStatus(b.id, !b.is_active);
                                setBranches(await businessApi.getBranches());
                                toast.success("Branch status updated");
                              }}
                            >
                              {b.is_active ? "Deactivate" : "Activate"}
                            </Button>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: TEAM & RBAC */}
        {canManageUsers && (
          <TabsContent value="team" className="space-y-6">
            <div className="grid gap-3 md:grid-cols-5">
              {ROLES.map((r) => (
                <Card key={r.value}>
                  <CardHeader className="p-4 pb-1">
                    <CardTitle className="text-sm">{r.label}</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 pt-1 text-xs text-muted-foreground">{r.summary}</CardContent>
                </Card>
              ))}
            </div>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Team Users & Role-Based Access</CardTitle>
                  <CardDescription>Assign roles, primary branches, branch overrides, and activate/deactivate accounts</CardDescription>
                </div>
                {hasPermission("users:manage") && (
                  <Button onClick={() => openTeamModal()} className="gap-2">
                    <UserCheck className="h-4 w-4" /> Add Team User
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Primary Branch</TableHead>
                      <TableHead>Status</TableHead>
                      {hasPermission("users:manage") && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((u) => {
                      const branchName = branches.find((b) => b.id === u.branch_id)?.name || "All / HQ";
                      return (
                        <TableRow key={u.id}>
                          <TableCell>
                            <div className="font-medium">{u.full_name}</div>
                            <div className="text-xs text-muted-foreground">{u.email}</div>
                          </TableCell>
                          <TableCell><Badge variant="outline">{u.role}</Badge></TableCell>
                          <TableCell className="text-xs">{branchName}</TableCell>
                          <TableCell>
                            <Badge variant={u.is_active ? "default" : "destructive"}>
                              {u.is_active ? "Active" : "Deactivated"}
                            </Badge>
                          </TableCell>
                          {hasPermission("users:manage") && (
                            <TableCell className="text-right space-x-1">
                              <Button size="sm" variant="ghost" onClick={() => openTeamModal(u)}>Edit</Button>
                              <Button size="sm" variant="outline" onClick={() => openBranchAssign(u)}>Branches</Button>
                              {u.id !== sessionUser?.id && (
                                <Button
                                  size="sm"
                                  variant={u.is_active ? "destructive" : "secondary"}
                                  onClick={async () => {
                                    await teamApi.toggleStatus(u.id, !u.is_active);
                                    setUsers(await teamApi.getUsers());
                                    toast.success(u.is_active ? "User deactivated" : "User activated");
                                  }}
                                >
                                  {u.is_active ? "Deactivate" : "Activate"}
                                </Button>
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      {/* Branch Dialog */}
      <Dialog open={branchDialogOpen} onOpenChange={setBranchDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingBranch ? "Edit Branch" : "Add Branch"}</DialogTitle>
            <DialogDescription>Configure store or warehouse branch details.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveBranch} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Code *</Label>
                <Input required placeholder="BLR-02" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value.toUpperCase() })} />
              </div>
              <div className="space-y-1">
                <Label>Type</Label>
                <Select value={branchForm.branch_type} onValueChange={(v) => setBranchForm({ ...branchForm, branch_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HQ">HQ</SelectItem>
                    <SelectItem value="STORE">Store</SelectItem>
                    <SelectItem value="WAREHOUSE">Warehouse</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Branch Name *</Label>
              <Input required value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="City" value={branchForm.city} onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })} />
              <Input placeholder="State" value={branchForm.state} onChange={(e) => setBranchForm({ ...branchForm, state: e.target.value })} />
            </div>
            <Input placeholder="Address" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} />
            <Input placeholder="Branch GSTIN (optional)" value={branchForm.gstin} onChange={(e) => setBranchForm({ ...branchForm, gstin: e.target.value.toUpperCase() })} />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setBranchDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Save Branch</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!invitationUrl} onOpenChange={(open) => { if (!open) setInvitationUrl(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Driver invitation</DialogTitle>
            <DialogDescription>Share this one-time link directly with the driver. It expires after 24 hours.</DialogDescription>
          </DialogHeader>
          <Label htmlFor="driver-invite-url">Invitation link</Label>
          <Input id="driver-invite-url" readOnly value={invitationUrl} onFocus={(event) => event.target.select()} />
        </DialogContent>
      </Dialog>

      {/* Team User Dialog */}
      <Dialog open={userDialogOpen} onOpenChange={(open) => {
        setUserDialogOpen(open);
        if (!open) setInviteDriver(true);
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingTeamUser ? "Edit Team User" : "Add Team User"}</DialogTitle>
            <DialogDescription>Assign RBAC role and primary branch.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveTeamUser} className="space-y-3">
            <div className="space-y-1">
              <Label>Full Name *</Label>
              <Input required value={userForm.full_name} onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })} />
            </div>
            {!editingTeamUser && (
              <>
                <div className="space-y-1">
                  <Label>Email *</Label>
                  <Input type="email" required value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} />
                </div>
                {userForm.role === "DRIVER" && <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={inviteDriver} onChange={(event) => setInviteDriver(event.target.checked)} />
                  Create an invitation link
                </label>}
                {!(userForm.role === "DRIVER" && inviteDriver) && <div className="space-y-1">
                  <Label>Initial Password *</Label>
                  <Input type="password" minLength={6} required value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} />
                </div>}
              </>
            )}
            <div className="space-y-1">
              <Label>Role *</Label>
              <Select value={userForm.role} onValueChange={(v) => setUserForm({ ...userForm, role: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Primary Branch</Label>
              <Select value={userForm.branch_id || "none"} onValueChange={(v) => setUserForm({ ...userForm, branch_id: v === "none" ? "" : v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">All / Organization Wide</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.name} ({b.code})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setUserDialogOpen(false)}>Cancel</Button>
              <Button type="submit">Save User</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Branch-Specific Permissions Dialog */}
      <Dialog open={branchAssignOpen} onOpenChange={setBranchAssignOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Branch Permissions — {assignTargetUser?.full_name}</DialogTitle>
            <DialogDescription>Restrict or override user roles per branch.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {branches.map((b) => {
              const found = assignRows.find((r) => r.branch_id === b.id);
              return (
                <div key={b.id} className="flex items-center justify-between gap-3 border p-2.5 rounded-lg">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!found}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setAssignRows([...assignRows, { branch_id: b.id, branch_role: assignTargetUser?.role || "MANAGER" }]);
                        } else {
                          setAssignRows(assignRows.filter((r) => r.branch_id !== b.id));
                        }
                      }}
                    />
                    <span>{b.name} ({b.code})</span>
                  </label>
                  {found && (
                    <Select
                      value={found.branch_role}
                      onValueChange={(v) =>
                        setAssignRows(assignRows.map((r) => (r.branch_id === b.id ? { ...r, branch_role: v } : r)))
                      }
                    >
                      <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {ROLES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              );
            })}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setBranchAssignOpen(false)}>Cancel</Button>
              <Button onClick={handleSaveBranchAssign}>Save Branch Access</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Settings;

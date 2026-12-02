import { useState } from "react";
import { ActionForm, Field, Load, statuses, useApi } from "../components/PageControls";
import { PetGrid } from "./Pets";
import { DeleteAnimal } from "./Account";
import { api } from "../services/api";

const tabs = [
  ["/account", "Overview"],
  ["/account/animals", "My Animals"],
  ["/account/applications", "Adoption Applications"],
  ["/account/settings", "Profile Settings"],
];
const applicationStatuses = [["new", "New"], ["in_review", "In Review"], ["approved", "Approved"], ["declined", "Declined"]];

export function Account({ account, logout, path, query, onUserChange }) {
  const { user } = account;
  if (!user) return <section className="container inner-page"><h1>My Account</h1><a href={account.loginLink}>Log in</a></section>;
  const staff = user.account_type === "shelter_staff" && user.shelter;
  const detail = path.match(/^\/account\/applications\/(\d+)$/);
  return (
    <section className="account-background">
      <div className={`container account-layout ${staff ? "with-sidebar" : ""}`}>
        {staff && <nav className="account-nav" aria-label="Shelter dashboard">
          {tabs.map(([url, label]) => <a key={url} href={`#${url}`}
            aria-current={(detail ? "/account/applications" : path) === url ? "page" : undefined}>{label}</a>)}
          <ActionForm onAction={logout}><button className="outline-btn">Log out</button></ActionForm>
        </nav>}
        <div>
          {staff ? <div className="account-panel">
            {path === "/account" && <ShelterOverview account={account} />}
            {path === "/account/animals" && <ShelterAnimals account={account} />}
            {path === "/account/settings" && <ProfileSettings account={account} onUserChange={onUserChange} />}
            {path === "/account/applications" && <Applications account={account} query={query} />}
            {detail && <ApplicationDetails key={detail[1]} account={account} id={detail[1]} query={query} />}
          </div> : path === "/account" ? <>
            <h1>My Profile</h1>
            <div className="account-panel">
              <ProfileSettings account={account} onUserChange={onUserChange} />
              <ActionForm onAction={logout} className="page-form logout-form"><button className="outline-btn">Log out</button></ActionForm>
            </div>
            {user.account_type === "adopter" && <MyApplications account={account} />}
          </> : <h1>This page is for shelter staff.</h1>}
        </div>
      </div>
    </section>
  );
}

// The adopter's own adoption applications and where each one stands
function MyApplications({ account }) {
  const state = useApi("/my-applications/", account.token);
  return (
    <section className="my-applications">
      <h2>My Applications</h2>
      <Load state={state}>{({ results }) => results.length ? (
        <ul className="account-list">
          {results.map((item) => (
            <li key={item.id} className="my-application">
              {item.animal.photo ? <img src={item.animal.photo} alt="" /> :
                <span className="my-application-photo" aria-hidden="true" />}
              <div>
                <h3><a href={`#/pets/${item.animal.id}`}>{item.animal.name}</a></h3>
                <p>{item.animal.shelter} · {item.animal.location}</p>
                <p className="pet-facts">Applied {new Date(item.created_at).toLocaleDateString()}</p>
              </div>
              <span className={`application-status ${item.status}`}>{item.status_label}</span>
            </li>
          ))}
        </ul>
      ) : <p>You haven’t applied to adopt any pets yet. <a href="#/pets">Explore pets</a></p>}</Load>
    </section>
  );
}

function ShelterOverview({ account }) {
  const animals = useApi("/my-animals/", account.token);
  const applications = useApi("/applications/", account.token);
  return <>
    <h1>Welcome, {account.user.shelter.name}!</h1>
    <div className="account-stats">
      <div><strong>{animals.data?.count ?? "—"}</strong>Total animals</div>
      <div><strong>{animals.data ? animals.data.results.filter((pet) => pet.status === "available").length : "—"}</strong>Available</div>
      <div><strong>{applications.data?.count ?? "—"}</strong>Applications</div>
    </div>
    {applications.error && <p role="alert" className="form-error">{applications.error}</p>}
    <h2>Recent Animals</h2>
    <Load state={animals}>{({ results }) => <PetGrid pets={results.slice(0, 2)} account={account} empty="No animals in your shelter yet." />}</Load>
    <a href="#/account/animals/new" className="primary-btn">+ Add Pet</a>
  </>;
}

function ShelterAnimals({ account }) {
  const [revision, setRevision] = useState(0);
  const animals = useApi("/my-animals/", account.token, revision);
  return <>
    <div className="section-bar"><h1>My Animals</h1><a href="#/account/animals/new" className="primary-btn">+ Add Pet</a></div>
    <Load state={animals}>{({ results }) => results.length ? (
      <ul className="account-list">{results.map((animal) => (
        <li key={animal.id} className="shelter-animal">
          {animal.photos[0] ? <img className="list-thumb" src={animal.photos[0]} alt="" loading="lazy" /> :
            <span className="list-thumb" aria-hidden="true" />}
          <div className="shelter-animal-info"><h3><a href={`#/pets/${animal.id}`}>{animal.name}</a></h3>
            <p>{animal.status_label}</p>
            <a href={`#/account/animals/${animal.id}`} className="outline-btn">Edit Pet</a></div>
          <ActionForm onAction={async (data) => {
            await api(`/animals/${animal.id}/status/`, { token: account.token, method: "PATCH", body: Object.fromEntries(data) });
            setRevision((current) => current + 1);
          }}>
            <Field label="Status" name="status" options={statuses} defaultValue={animal.status} />
            <button className="outline-btn">Update status</button>
          </ActionForm>
          <DeleteAnimal animal={animal} token={account.token} onDeleted={() => setRevision((current) => current + 1)} />
        </li>
      ))}</ul>
    ) : <p>No animals in your shelter yet.</p>}</Load>
  </>;
}

function ProfileSettings({ account, onUserChange }) {
  const { user, token } = account;
  const shelter = user.shelter;
  const [editing, setEditing] = useState(Boolean(shelter));
  const [saved, setSaved] = useState(false);
  return <>
    <h2>{shelter ? "Shelter Profile" : "Personal Information"}</h2>
    {editing ? <ActionForm onAction={async (data) => {
      const updated = await api(shelter ? "/auth/shelter/" : "/auth/me/", {
        token, method: "PATCH", body: Object.fromEntries(data),
      });
      onUserChange(updated);
      setSaved(true);
      if (!shelter) setEditing(false);
    }}>
      {shelter ? <>
        <Field label="Shelter name" name="name" required maxLength={100} defaultValue={shelter.name} />
        <Field label="Location (City)" name="city" required maxLength={100} defaultValue={shelter.city} />
        <Field label="Contact phone" name="phone" type="tel" maxLength={30} defaultValue={shelter.phone} />
        <Field label="Short description" name="description" multiline maxLength={200} defaultValue={shelter.description} />
      </> : <>
        <Field label="Full name" name="full_name" required maxLength={150} defaultValue={user.full_name} />
        <Field label="Phone number" name="phone" type="tel" maxLength={30} defaultValue={user.phone} />
      </>}
      <button className="primary-btn">Save Changes</button>
      {!shelter && <button type="button" className="outline-btn" onClick={() => setEditing(false)}>Cancel</button>}
    </ActionForm> : <>
      <dl className="profile-fields">
        <div><dt>Full name</dt><dd>{user.full_name || "—"}</dd></div>
        <div><dt>Phone number</dt><dd>{user.phone || "—"}</dd></div>
        <div><dt>Email address</dt><dd>{user.email}</dd></div>
        <div><dt>Account type</dt><dd>{user.account_type_label}</dd></div>
      </dl>
      <button type="button" className="primary-btn" onClick={() => { setSaved(false); setEditing(true); }}>Edit Profile</button>
    </>}
    {saved && <p role="status">Changes saved.</p>}
  </>;
}

function Applications({ account, query }) {
  const applications = useApi("/applications/", account.token);
  const selected = new URLSearchParams(query).get("status") || "new";
  const status = applicationStatuses.some(([value]) => value === selected) ? selected : "new";
  return <>
    <h1>Adoption Applications</h1>
    <Load state={applications}>{({ results }) => {
      const filtered = results.filter((item) => item.status === status);
      return <>
        <nav className="application-tabs" aria-label="Application status">
          {applicationStatuses.map(([value, label]) => <a key={value} href={`#/account/applications?status=${value}`}
            aria-current={status === value ? "page" : undefined}>{label} ({results.filter((item) => item.status === value).length})</a>)}
        </nav>
        {filtered.length ? <ul className="account-list">{filtered.map((item) => (
          <li key={item.id}><div><h3>{item.animal.name} — {item.full_name}</h3><p>{item.status_label}</p></div>
            <a href={`#/account/applications/${item.id}?status=${status}`}>View →</a></li>
        ))}</ul> : <p className="empty-state">No applications with this status.</p>}
      </>;
    }}</Load>
  </>;
}

function ApplicationDetails({ account, id, query }) {
  const path = `/applications/${id}/`;
  const [revision, setRevision] = useState(0);
  const state = useApi(path, account.token, revision);
  const status = new URLSearchParams(query).get("status");
  const actions = [["declined", "Decline"], ["approved", "Approve"]];
  return <>
    <a href={`#/account/applications${status ? `?${new URLSearchParams({ status })}` : ""}`}>← Adoption Applications</a>
    <h1>Application Details</h1>
    <Load state={state}>{(item) => <>
      <p>Pet: <a href={`#/pets/${item.animal.id}`}>{item.animal.name}</a> · {item.status_label}</p>
      <dl className="profile-fields">
        <div><dt>Applicant name</dt><dd>{item.full_name}</dd></div>
        <div><dt>Email</dt><dd>{item.email}</dd></div>
        <div><dt>Phone</dt><dd>{item.phone}</dd></div>
        <div><dt>Message</dt><dd>{item.message}</dd></div>
      </dl>
      <ActionForm className="page-form application-actions" onAction={async (data) => {
        await api(path, { token: account.token, method: "PATCH", body: { status: data.get("status") } });
        setRevision((current) => current + 1);
      }}>
        {(item.status === "new" ? [["in_review", "Mark In Review"], ...actions] : actions)
          .filter(([value]) => value !== item.status)
          .map(([value, label]) => <button key={value} name="status" value={value}
            className={value === "approved" ? "primary-btn" : "outline-btn"}>{label}</button>)}
      </ActionForm>
    </>}</Load>
  </>;
}

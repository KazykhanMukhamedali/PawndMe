import { useState } from "react";
import PetCard, { FavoriteButton } from "../components/PetCard";
import { PawScatter } from "../components/Paw";
import { ActionForm, Field, Load, any, personalities, sizes, types, useApi } from "../components/PageControls";
import { api } from "../services/api";

const ages = [["up_to_1", "Up to 1 year"], ["1_3", "2–3 years"], ["4_7", "4–7 years"], ["8_plus", "8+ years"]];
const pageSize = 12;

// [color, top, left, size, rotation] for the paws on the catalog banner
const bannerPaws = [
  ["beige", "22%", "8%", 34, -14],
  ["pink", "52%", "14%", 32, -18],
  ["pink", "8%", "63%", 34, 18],
  ["beige", "32%", "36%", 26, 12],
  ["beige", "36%", "90%", 34, 16],
  ["pink", "50%", "77%", 32, 20],
  ["beige", "58%", "67%", 32, -10],
  ["blue", "14%", "24%", 18, -8],
];

export function PetGrid({ pets, account, empty = "No pets found.", onRemoved }) {
  if (!pets.length) return <p className="empty-state">{empty}</p>;
  return (
    <div className="pets-grid">
      {pets.map((pet) => <PetCard key={pet.id} pet={pet} account={account} onRemoved={onRemoved} />)}
    </div>
  );
}

export function Catalog({ query, account }) {
  const params = new URLSearchParams(query);
  const page = Math.max(1, Number(params.get("page")) || 1);
  const sort = params.get("sort") || "newest";
  params.delete("page");
  params.delete("sort");
  const state = useApi(`/animals/?${params}`, account.token);
  const locations = useApi("/animals/locations/");
  const cityOptions = new Set(locations.data ?? []);
  if (params.get("location")) cityOptions.add(params.get("location"));

  function filter(data) {
    const next = new URLSearchParams();
    for (const [name, value] of data) {
      if (value.trim()) next.set(name, value.trim());
    }
    if (sort !== "newest") next.set("sort", sort);
    location.hash = `/pets${next.size ? `?${next}` : ""}`;
  }

  const [resets, setResets] = useState(0);

  function clearFilters() {
    setResets(resets + 1);  // empties fields typed but not searched yet
    location.hash = "/pets";
  }

  return (
    <>
      <div className="catalog-banner">
        <PawScatter paws={bannerPaws} />
        <div className="container">
          <span className="hero-tag">Adopt. Love. Repeat.</span>
          <h1>Find Your Perfect <span>Companion</span></h1>
          <p>Every pet deserves a loving home. Use the filters below to meet the one who is waiting for you.</p>
        </div>
      </div>
      <section className="container browse-page">
        <ActionForm key={`${params}|${resets}`} onAction={filter} className="filter-form">
          <Field label="Search by name, breed or location" name="search" type="search" placeholder="Name, breed or location" defaultValue={params.get("search") ?? ""} />
          <div className="filter-row">
            <Field label="Animal" name="type" options={any("All animals", types)} defaultValue={params.get("type") ?? ""} />
            <Field label="Size" name="size" options={any("Any size", sizes)} defaultValue={params.get("size") ?? ""} />
            <Field label="Age" name="age_group" options={any("Any age", ages)} defaultValue={params.get("age_group") ?? ""} />
            <Field label="Personality" name="personality" options={any("Any personality", personalities)} defaultValue={params.get("personality") ?? ""} />
            <Field label="Location" name="location" options={any("Any location", [...cityOptions].map((city) => [city, city]))} defaultValue={params.get("location") ?? ""} />
            <button className="primary-btn">Search</button>
            <button type="button" className="clear-btn" onClick={clearFilters}>Clear all</button>
          </div>
        </ActionForm>
        <Load state={state}>{({ results }) => {
          const sorted = [...results];
          if (sort === "name") sorted.sort((left, right) => left.name.localeCompare(right.name));
          if (sort === "youngest") sorted.sort((left, right) => left.age - right.age);
          const pages = Math.max(1, Math.ceil(results.length / pageSize));
          const current = Math.min(Math.floor(page), pages);
          const pageLink = (number) => {
            const next = new URLSearchParams(params);
            if (sort !== "newest") next.set("sort", sort);
            next.set("page", number);
            return `#/pets?${next}`;
          };
          return (
            <>
              <div className="catalog-toolbar">
                <p>{results.length} {results.length === 1 ? "pet" : "pets"} found</p>
                <Field label="Sort by" value={sort} options={[["newest", "Newest first"], ["name", "Name A–Z"], ["youngest", "Youngest first"]]}
                  onChange={(event) => {
                    const next = new URLSearchParams(params);
                    next.set("sort", event.target.value);
                    location.hash = `/pets?${next}`;
                  }} />
              </div>
              <PetGrid pets={sorted.slice((current - 1) * pageSize, current * pageSize)} account={account} />
              {pages > 1 && <nav className="pagination" aria-label="Catalog pages">
                {current > 1 && <a href={pageLink(current - 1)}>Previous</a>}
                <span>Page {current} of {pages}</span>
                {current < pages && <a href={pageLink(current + 1)}>Next</a>}
              </nav>}
            </>
          );
        }}</Load>
      </section>
    </>
  );
}

export function Favorites({ account, embedded = false }) {
  const [revision, setRevision] = useState(0);
  const adopter = account.user?.account_type === "adopter";
  const state = useApi(adopter ? "/favorites/" : null, account.token, revision);

  return (
    <section className={embedded ? "embedded-favorites" : "container inner-page"}>
      {embedded ? <h2>My Favorites</h2> : <h1>Your Favorite Paws</h1>}
      {adopter ? <Load state={state}>{({ results }) =>
        <PetGrid pets={results} account={account} empty="You haven’t saved any pets yet." onRemoved={() => setRevision((value) => value + 1)} />
      }</Load> : account.user ? <p>Favorites are available to adopters.</p> :
        <p><a href={account.loginLink}>Log in</a> to see your favorite pets.</p>}
    </section>
  );
}

export function PetProfile({ id, account }) {
  const state = useApi(`/animals/${id}/`, account.token);
  const [sent, setSent] = useState(false);
  const [applying, setApplying] = useState(false);

  return (
    <section className="account-background">
    <div className="container inner-page">
      <a href="#/pets">← Explore Pets</a>
      <Load state={state}>{(pet) => (
        <>
        <h1 className="pet-profile-title">Meet {pet.name}</h1>
        <div className="profile-layout pet-profile-layout">
          <div className="pet-gallery">
            {pet.photos.length ? pet.photos.map((photo, index) => (
              <img key={photo} src={photo} alt={`${pet.name}, photo ${index + 1}`} />
            )) : <div className="photo-placeholder">No photo available</div>}
          </div>
          <div className="account-panel">
            <p className="eyebrow">{pet.status_label}</p>
            <h1>{pet.name}</h1>
            <p className="pet-facts">{pet.breed || pet.type} · {pet.age ? `${pet.age} yr` : "Under 1 yr"}{pet.gender && ` · ${pet.gender}`} · {pet.size}{pet.personality && ` · ${pet.personality}`}</p>
            <p>{pet.shelter.name} · {pet.location}</p>
            {pet.description && <><h2>About {pet.name}</h2><p>{pet.description}</p></>}
            {pet.health_info && <><h2>Health information</h2><p>{pet.health_info}</p></>}
            <div className="profile-actions">
              {pet.status === "available" && !sent && !pet.has_applied && !applying &&
                (account.user?.account_type === "adopter" ?
                  <button className="primary-btn" onClick={() => setApplying(true)}>Apply to Adopt →</button> :
                  !account.user && <a href={account.loginLink} className="primary-btn">Log in to Apply</a>)}
              <FavoriteButton pet={pet} account={account} />
            </div>
            {(sent || pet.has_applied) ? <p role="status">Your adoption application has been sent.</p> :
              pet.status === "available" && applying && account.user?.account_type === "adopter" && (
                <>
                  <h2>Apply to adopt {pet.name}</h2>
                  <ActionForm onAction={async (data) => {
                    await api(`/animals/${id}/apply/`, { token: account.token, method: "POST", body: Object.fromEntries(data) });
                    setSent(true);
                  }}>
                    <Field label="Full name" name="full_name" defaultValue={account.user.full_name?.slice(0, 100)} required maxLength={100} />
                    <Field label="Phone number" name="phone" type="tel" defaultValue={account.user.phone} required maxLength={30} />
                    <Field label="Email" name="email" type="email" defaultValue={account.user.email} required />
                    <Field label="Tell us about your home and experience with pets" name="message" multiline required maxLength={500} />
                    <button className="primary-btn">Send application</button>
                  </ActionForm>
                </>
              )}
          </div>
        </div>
        </>
      )}</Load>
    </div>
    </section>
  );
}

import { ActionForm, Field, Load, any, personalities, sizes, statuses, types, useApi } from "../components/PageControls";
import { api } from "../services/api";

export function AnimalEditor({ id, account }) {
  const staff = account.user?.account_type === "shelter_staff";
  const state = useApi(staff && id ? `/animals/${id}/` : null, account.token);
  return (
    <section className="account-background">
      <div className="container account-layout"><div className="account-panel">
      <a href="#/account/animals">← My Animals</a>
      <h1>{id ? "Edit Pet" : "Add New Pet"}</h1>
      {staff ? id ? <Load state={state}>{(animal) =>
        animal.shelter.id === account.user.shelter?.id ? <AnimalForm animal={animal} token={account.token} /> :
          <p>You can only edit animals from your shelter.</p>
      }</Load> : <AnimalForm token={account.token} /> :
        <p>{account.user ? "This page is for shelter staff." : <a href={account.loginLink}>Log in as shelter staff</a>}</p>}
      </div></div>
    </section>
  );
}

function AnimalForm({ animal, token }) {
  async function save(data) {
    const photos = data.getAll("photos").filter((photo) => photo.size > 0);
    data.delete("photos");
    for (const photo of photos) data.append("photos", photo);
    await api(animal ? `/animals/${animal.id}/` : "/animals/", {
      token, method: animal ? "PATCH" : "POST", body: data,
    });
    location.hash = "/account/animals";
  }

  return (
    <>
      <ActionForm onAction={save}>
        <Field label="Name" name="name" defaultValue={animal?.name} required maxLength={50} />
        <Field label="Breed" name="breed" defaultValue={animal?.breed} maxLength={100} />
        <Field label="Gender" name="gender" options={any("Unknown", [["female", "Female"], ["male", "Male"]])} defaultValue={animal?.gender} />
        <Field label="Type" name="type" options={types} defaultValue={animal?.type} />
        <Field label="Age in years (0 if under 1)" name="age" type="number" min={0} max={32767} defaultValue={animal?.age} required />
        <Field label="Size" name="size" options={sizes} defaultValue={animal?.size} />
        {animal && <Field label="Status" name="status" options={statuses} defaultValue={animal.status} />}
        <Field label="Location" name="location" defaultValue={animal?.location} required maxLength={100} />
        <Field label="Personality" name="personality" options={any("Select personality", personalities)} defaultValue={animal?.personality} />
        <Field label="Health information" name="health_info" defaultValue={animal?.health_info} multiline />
        <Field label="Description" name="description" defaultValue={animal?.description} multiline maxLength={1000} />
        <Field label={animal ? "Replace photos (up to 5 JPG or PNG files)" : "Photos (1–5 JPG or PNG files)"}
          name="photos" type="file" accept="image/jpeg,image/png" multiple required={!animal} />
        <button className="primary-btn">Save profile</button>
      </ActionForm>
      {animal && <DeleteAnimal animal={animal} token={token} onDeleted={() => { location.hash = "/account/animals"; }} />}
    </>
  );
}

export function DeleteAnimal({ animal, token, onDeleted }) {
  return <ActionForm onAction={async () => {
    if (!window.confirm(`Delete ${animal.name}’s profile and its adoption applications?`)) return;
    await api(`/animals/${animal.id}/`, { token, method: "DELETE" });
    onDeleted();
  }}><button className="outline-btn danger-btn">Delete profile</button></ActionForm>;
}

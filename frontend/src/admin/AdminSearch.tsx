import { useSearchParams } from "react-router-dom";
import { Button } from "../shared/ui";

export function AdminSearch({
  fields,
}: {
  fields: Array<{ name: string; label: string; placeholder?: string }>;
}) {
  const [search, setSearch] = useSearchParams();
  return (
    <form
      key={search.toString()}
      className="admin-filter"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const next = new URLSearchParams();
        for (const field of fields) {
          const value = String(form.get(field.name) || "").trim();
          if (value) next.set(field.name, value);
        }
        setSearch(next);
      }}
    >
      {fields.map((field) => (
        <label className="field" key={field.name}>
          {field.label}
          <input
            name={field.name}
            defaultValue={search.get(field.name) || ""}
            placeholder={field.placeholder}
            maxLength={field.name === "q" ? 100 : 64}
          />
        </label>
      ))}
      <Button type="submit">查询</Button>
    </form>
  );
}

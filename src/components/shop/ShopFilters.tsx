/** The search and filter form. Rendered disabled in the loading state, so the
 *  real one takes its place without moving the page. */
export default function ShopFilters({
  search,
  collection,
  family,
  sort = "newest",
  disabled = false,
}: {
  search?: string;
  collection?: string;
  family?: string;
  sort?: string;
  disabled?: boolean;
}) {
  return (
    <form className="shop-filters" action="/shop">
      <label>
        <span>Search</span>
        <input
          name="search"
          defaultValue={search}
          disabled={disabled}
          placeholder="Name, note or mood"
        />
      </label>
      <label>
        <span>Range</span>
        <select
          name="collection"
          defaultValue={collection ?? ""}
          disabled={disabled}
        >
          <option value="">All products</option>
          <option value="unisex">Single fragrances</option>
          <option value="combos">Combos</option>
        </select>
      </label>
      <label>
        <span>Scent family</span>
        <select name="family" defaultValue={family ?? ""} disabled={disabled}>
          <option value="">All families</option>
          {["Woody", "Fresh", "Floral", "Amber", "Mixed"].map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label>
        <span>Sort</span>
        <select name="sort" defaultValue={sort} disabled={disabled}>
          <option value="newest">Featured</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
          <option value="name">Name</option>
        </select>
      </label>
      <button className="lux-button" disabled={disabled}>
        Refine
      </button>
    </form>
  );
}

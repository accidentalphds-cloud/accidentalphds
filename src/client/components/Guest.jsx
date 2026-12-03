/** "with <guest>" line; renders nothing when the episode has no guest */
export default function Guest({ name }) {
  return name ? <span className="guest">with {name}</span> : null;
}

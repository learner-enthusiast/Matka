/** A heading whose words rise one after another. It reads as plain text. */
export const Words = ({ text }: { text: string }) =>
  text.split(" ").map((word, index, all) => (
    <span key={index}>
      <span className="word">
        <span style={{ animationDelay: `${String(index * 55)}ms` }}>
          {word}
        </span>
      </span>
      {index < all.length - 1 && " "}
    </span>
  ));

type Props = {
  arabic: string;
  english?: string;
  onPress?: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
};

export function SurahCard({
  arabic,
  english,
  onPress,
  isFavorite,
  onToggleFavorite,
}: Props) {
  return (
    <div className="surah-card-wrap">
      <button type="button" onClick={onPress} className="surah-card-btn">
        <div className="surah-card-inner">
          <span className="surah-card-arabic" dir="rtl">
            {arabic}
          </span>
          {english ? (
            <span className="surah-card-english">{english}</span>
          ) : null}
        </div>
      </button>
      {onToggleFavorite && (
        <button
          type="button"
          className={`card-fav-btn${isFavorite ? " active" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          aria-label={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
          title={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
        >
          {isFavorite ? "♥" : "♡"}
        </button>
      )}
    </div>
  );
}

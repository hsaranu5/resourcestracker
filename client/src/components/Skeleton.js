import React from 'react';

/**
 * Grey rows in the shape of the cards that are on their way, so the page
 * keeps its height while a list loads and nothing reads as "nothing here".
 *
 * Each row is built from the real card's own parts with blank text inside
 * (never the class `resource-item` itself: the rows are not cards, and must
 * not be counted or waited for as cards),
 * so at every width and text size it is as tall as a plain card: a name, a
 * badge, the address, the hours and the buttons. The rows are hidden from
 * screen readers, which get the one sentence in `label` instead.
 */
const Bar = ({ w }) => <span className="skeleton-bar" style={{ width: w }}>&nbsp;</span>;

const PlaceRow = () => (
  <div className="skeleton-place skeleton-row" aria-hidden="true">
    <div className="resource-top">
      <span className="resource-icon skeleton-block" />
      <div className="resource-titles">
        <h3><Bar w="62%" /></h3>
      </div>
    </div>
    <div className="badge-row"><span className="badge skeleton-block"><Bar w="64px" /></span></div>
    <div className="address"><Bar w="78%" /></div>
    <div className="hours"><Bar w="55%" /></div>
    <div className="card-actions">
      <span className="action skeleton-block"><Bar w="92px" /></span>
      <span className="action skeleton-block"><Bar w="72px" /></span>
      <span className="action skeleton-block"><Bar w="56px" /></span>
    </div>
  </div>
);

const EventRow = () => (
  <div className="event-card skeleton-row" aria-hidden="true">
    <div className="resource-top">
      <span className="resource-icon skeleton-block" />
      <div className="resource-titles">
        <h3><Bar w="58%" /></h3>
        <div className="organization"><Bar w="36%" /></div>
      </div>
    </div>
    <div className="address"><Bar w="48%" /></div>
    <div className="address"><Bar w="66%" /></div>
    <div className="card-actions">
      <span className="action-primary skeleton-block"><Bar w="80px" /></span>
    </div>
  </div>
);

const PostRow = () => (
  <div className="post-item skeleton-row" aria-hidden="true">
    <div className="post-head">
      <span className="post-cat skeleton-block"><Bar w="60px" /></span>
    </div>
    <h4><Bar w="54%" /></h4>
    <div className="content"><Bar w="88%" /></div>
    <div className="meta"><Bar w="38%" /></div>
  </div>
);

const ROWS = { place: PlaceRow, event: EventRow, post: PostRow };

const SkeletonList = ({ kind = 'place', rows = 6, label }) => {
  const Row = ROWS[kind];
  return (
    <div className={`skeleton-list skeleton-list-${kind}`}>
      <p className="visually-hidden" role="status">{label}</p>
      {Array.from({ length: rows }, (_, i) => <Row key={i} />)}
    </div>
  );
};

export default SkeletonList;

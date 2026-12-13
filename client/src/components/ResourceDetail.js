import React, { useLayoutEffect, useRef } from 'react';
import Icon from '../icons';
import {
  categoryOf, googleMapsUrl, placeStatus, organizationLine, confirmNote, addressesInHours, FARES_URL,
  telHref, websiteLink
} from '../lib';
import { OpenBadge, VerifiedWarning } from './ResourceList';
import { TextAndChat } from './CrisisStrip';
import ReportRow from './ReportRow';
import { textAction, chatLink } from '../crisis';
import { isPhone } from '../device';
import { useDialogFocus } from '../dialogFocus';
import { track } from '../usage';

/**
 * Detail sheet for a resource — mirrors the iOS info screen:
 * header, what to do next, SERVICES chips, ABOUT, DETAILS rows, source footer.
 *
 * At most one action is filled (D2): Call on a phone, else Directions. A
 * computer can't call, so there the number is large text (still a link, for
 * the few that can) and Directions is the filled one. With two addresses
 * neither link is: which is right depends on the day.
 *
 * A dialog over the page: focus starts on the name and stays inside, and App
 * gives it back to the button that opened it. `listed` is null for a place
 * that has left the list while its details were open: it can't be ticked.
 * `onShowOnMap` comes on a phone only, where the map is another screen (D3).
 */
const ResourceDetail = ({ resource, onClose, showDistance = false, listed = null, onToggleListed, onShowOnMap = null }) => {
  const cat = categoryOf(resource.type);
  const maps = googleMapsUrl(resource);
  const addresses = addressesInHours(resource);
  const tel = telHref(resource.phone);
  const website = websiteLink(resource.website);
  const services = (resource.services || '').split(';').map((s) => s.trim()).filter(Boolean);
  const read = placeStatus(resource);
  const hotlineToo = Boolean(read.hotline) && read.status !== 'hotline';
  const warning = confirmNote(resource);

  const phone = isPhone();
  const label = String(resource.id);

  const box = useRef(null);
  const name = useRef(null);
  const toName = () => { if (name.current) name.current.focus({ preventScroll: true }); };
  useLayoutEffect(toName, []);
  useDialogFocus(box, toName, onClose);

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-name"
        ref={box}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-top">
          <button className="sheet-done" onClick={onClose}>Done</button>
        </div>

        <div className="sheet-header">
          <span className="resource-icon resource-icon-lg" style={{ background: cat.color }}>
            <Icon name={cat.key} size={22} />
          </span>
          <div>
            <h2 id="sheet-name" tabIndex={-1} ref={name}>{resource.name}</h2>
            {organizationLine(resource) && <div className="organization">{organizationLine(resource)}</div>}
          </div>
        </div>

        <div className="sheet-badges">
          <OpenBadge resource={resource} />
          <VerifiedWarning resource={resource} />
          {showDistance && resource.distanceMiles != null && (
            <span className="sheet-distance">
              {resource.distanceMiles < 0.1 ? 'Less than 0.1' : resource.distanceMiles.toFixed(1)} mi away
            </span>
          )}
        </div>

        {tel && !phone && (
          <a className="sheet-number" href={tel} onClick={() => track('call', { label })}>
            <span className="visually-hidden">Phone: </span>{resource.phone}
          </a>
        )}

        {((tel && phone) || maps || addresses || onShowOnMap) && (
          <div className="sheet-actions">
            {tel && phone && (
              <a className="sheet-action sheet-action-main" href={tel} onClick={() => track('call', { label })}>
                <Icon name="phone" size={16} /> Call {resource.phone}
              </a>
            )}
            {/* Hours that name a second address: each gets its own link, said
                with the hours it belongs to. */}
            {addresses ? addresses.map((a) => (
              <a
                key={a.address}
                className="sheet-action sheet-action-address"
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('directions', { label })}
              >
                <Icon name="directions" size={16} /> {a.when} · {a.address}
              </a>
            )) : maps && (
              <a
                className={`sheet-action${tel && phone ? '' : ' sheet-action-main'}`}
                href={maps}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('directions', { label })}
              >
                <Icon name="directions" size={16} /> Directions
              </a>
            )}
            {onShowOnMap && (
              <button type="button" className="sheet-action" onClick={() => onShowOnMap(resource)}>
                <Icon name="pin" size={16} /> Show on map
              </button>
            )}
          </div>
        )}
        {(addresses || maps) && (
          <p className="sheet-fare">
            KC buses are no longer fare-free. Fares:{' '}
            <a href={FARES_URL} target="_blank" rel="noopener noreferrer">ridekc.org/fares</a>
          </p>
        )}

        {/* A crisis line that takes texts or chats: how, each 44 px tall. */}
        <TextAndChat text={textAction(resource)} chat={chatLink(resource)} label={label} className="reach sheet-reach" />

        {/* The card's own tick, so the list needn't be found again (D2). */}
        {listed != null && (
          <label className="sheet-add">
            <input type="checkbox" checked={listed} onChange={() => onToggleListed(resource.id)} />
            Add to my list
          </label>
        )}

        {services.length > 0 && (
          <section>
            <h3 className="sheet-section-title">Services</h3>
            <div className="service-chips">
              {services.map((s) => <span key={s} className="service-chip">{s}</span>)}
            </div>
          </section>
        )}

        {resource.description && (
          <section>
            <h3 className="sheet-section-title">About</h3>
            <p className="sheet-about">{resource.description}</p>
          </section>
        )}

        <section>
          <h3 className="sheet-section-title">Details</h3>
          <div className="detail-rows">
            {resource.address && (
              <div className="detail-row">
                <Icon name="pin" size={15} />
                <div>
                  <div className="detail-label">Address</div>
                  <div>
                    {resource.address}
                    {resource.city ? `, ${resource.city}` : ''}
                    {resource.state ? `, ${resource.state}` : ''}
                    {resource.zip_code ? `, ${resource.zip_code}` : ''}
                  </div>
                </div>
              </div>
            )}
            {resource.hours && (
              <div className="detail-row">
                <Icon name="clock" size={15} />
                <div>
                  <div className="detail-label">Hours</div>
                  <div>{resource.hours}</div>
                  {/* Drop-in hours and a phone line that answers at any hour:
                      the line gets its own row, so "Closed now" isn't the
                      whole story. */}
                  {hotlineToo && <div className="detail-hotline">Hotline: 24/7</div>}
                </div>
              </div>
            )}
            {resource.phone && !tel && (
              <div className="detail-row">
                <Icon name="phone" size={15} />
                <div>
                  <div className="detail-label">Phone</div>
                  <div>{resource.phone}</div>
                </div>
              </div>
            )}
            {website && (
              <div className="detail-row">
                <Icon name="info" size={15} />
                <div>
                  <div className="detail-label">Website</div>
                  <a
                    className="website-pill"
                    href={website.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Website: ${website.host}`}
                    onClick={() => track('website', { label })}
                  >
                    {website.host}
                  </a>
                </div>
              </div>
            )}
            {resource.eligibility && (
              <div className="detail-row">
                <Icon name="info" size={15} />
                <div>
                  <div className="detail-label">Who it's for</div>
                  <div>{resource.eligibility}</div>
                </div>
              </div>
            )}
          </div>
        </section>

        {warning && (
          <div className="sheet-warn">
            <Icon name="alert" size={15} />
            <div>
              <strong>{warning.lead}</strong> {warning.rest}
            </div>
          </div>
        )}

        <footer className="sheet-footer">
          {resource.source && <div>Source: {resource.source}</div>}
          <div>Hours and availability change often. Calling ahead saves a trip.</div>
        </footer>

        {/* Keyed, so one place's thanks never stands under another. */}
        <ReportRow key={resource.id} id={resource.id} />
      </div>
    </div>
  );
};

export default ResourceDetail;

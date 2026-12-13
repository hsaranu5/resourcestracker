import React, { useEffect } from 'react';
import Icon from '../icons';
import {
  categoryOf, googleMapsUrl, placeStatus, organizationLine, confirmNote, addressesInHours, FARES_URL,
  telHref, websiteLink
} from '../lib';
import { OpenBadge, VerifiedWarning } from './ResourceList';
import { TextAndChat } from './CrisisStrip';
import ReportRow from './ReportRow';
import { textAction, chatLink } from '../crisis';
import { track } from '../usage';

/**
 * Detail sheet for a resource — mirrors the iOS info screen:
 * header, maps handoff, SERVICES chips, ABOUT, DETAILS rows, source footer.
 */
const ResourceDetail = ({ resource, onClose, showDistance = false }) => {
  const cat = categoryOf(resource.type);
  const maps = googleMapsUrl(resource);
  const addresses = addressesInHours(resource);
  const tel = telHref(resource.phone);
  const website = websiteLink(resource.website);
  const services = (resource.services || '').split(';').map((s) => s.trim()).filter(Boolean);
  const read = placeStatus(resource);
  const hotlineToo = Boolean(read.hotline) && read.status !== 'hotline';
  const warning = confirmNote(resource);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-top">
          <button className="sheet-done" onClick={onClose}>Done</button>
        </div>

        <div className="sheet-header">
          <span className="resource-icon resource-icon-lg" style={{ background: cat.color }}>
            <Icon name={cat.key} size={22} />
          </span>
          <div>
            <h2>{resource.name}</h2>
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

        {/* A crisis line that takes texts or chats: how, each 44 px tall. */}
        <TextAndChat
          text={textAction(resource)}
          chat={chatLink(resource)}
          label={String(resource.id)}
          className="reach sheet-reach"
        />

        {addresses ? (
          // Hours that name a second address: each gets its own link, said
          // with the hours it belongs to.
          <div className="sheet-addresses">
            {addresses.map((a) => (
              <a
                key={a.address}
                className="sheet-maps-button"
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('directions', { label: String(resource.id) })}
              >
                <Icon name="directions" size={16} /> {a.when} · {a.address}
              </a>
            ))}
          </div>
        ) : maps && (
          <a
            className="sheet-maps-button"
            href={maps}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track('directions', { label: String(resource.id) })}
          >
            <Icon name="directions" size={16} /> Google Maps
          </a>
        )}
        {(addresses || maps) && (
          <p className="sheet-fare">
            KC buses are no longer fare-free. Fares:{' '}
            <a href={FARES_URL} target="_blank" rel="noopener noreferrer">ridekc.org/fares</a>
          </p>
        )}

        {services.length > 0 && (
          <section>
            <h4 className="sheet-section-title">Services</h4>
            <div className="service-chips">
              {services.map((s) => <span key={s} className="service-chip">{s}</span>)}
            </div>
          </section>
        )}

        {resource.description && (
          <section>
            <h4 className="sheet-section-title">About</h4>
            <p className="sheet-about">{resource.description}</p>
          </section>
        )}

        <section>
          <h4 className="sheet-section-title">Details</h4>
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
            {resource.phone && (
              <div className="detail-row">
                <Icon name="phone" size={15} />
                <div>
                  <div className="detail-label">Phone</div>
                  <div>
                    {tel ? (
                      <a href={tel} onClick={() => track('call', { label: String(resource.id) })}>
                        {resource.phone}
                      </a>
                    ) : resource.phone}
                  </div>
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
                    onClick={() => track('website', { label: String(resource.id) })}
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

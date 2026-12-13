import React, { memo, useImperativeHandle, forwardRef } from 'react';
import axios from 'axios';
import Icon from '../icons';
import { POST_CATEGORIES, relativeTime } from '../lib';
import { useClock, currentClock } from '../clock';
import { useServerList, ListNotice } from '../serverList';
import SkeletonList from './Skeleton';

const API_URL = process.env.REACT_APP_API_URL || '/api';

/**
 * Verified community feed (/community/posts): org-authored, pinned-first,
 * expired posts filtered server-side (and archived to /data a week out).
 */
const expired = (post, now) => Boolean(post.expiresAt) && new Date(post.expiresAt).getTime() <= now;

const NONE = [];

const fetchPosts = (signal) => axios.get(`${API_URL}/community/posts`, { signal }).then((res) => res.data.posts || []);

// `shown`: whether it is on screen. It stays mounted while it isn't (C1) and
// asks again each time it is.
const CommunityPosts = memo(forwardRef(({ shown = true }, ref) => {
  const list = useServerList('posts', fetchPosts, shown);
  const posts = list.rows || NONE;
  useImperativeHandle(ref, () => ({ refresh: list.retry }));

  // The shared clock, read as the number of loaded posts whose time is up: a
  // closure notice that ends at noon leaves the screen by 12:01, not when the
  // tab is next left. The server would no longer send it either.
  useClock((now) => posts.filter((p) => expired(p, now.ms)).length);
  const current = posts.filter((p) => !expired(p, currentClock().ms));

  if (!list.rows) {
    // Still asking, or the load failed with no copy saved: never "No posts yet".
    return (
      <div className="posts-container">
        {list.problem === 'failed'
          ? <ListNotice list={list} failed="Couldn't load posts." />
          : (
            <>
              <ListNotice list={list} />
              <SkeletonList kind="post" rows={4} label="Loading posts..." />
            </>
          )}
      </div>
    );
  }

  return (
    <div className="posts-container">
      <ListNotice list={list} />
      {current.length === 0 ? (
        <div className="empty-state">
          <p>No posts yet</p>
          <p style={{ fontSize: '12px' }}>Updates from verified organizations will appear here.</p>
        </div>
      ) : (
        current.map((post) => {
          const cat = POST_CATEGORIES[post.category] || POST_CATEGORIES.update;
          return (
            <div key={post.id} className="post-item">
              <div className="post-head">
                {post.pinned && (
                  <span className="post-pin" title="Pinned"><Icon name="pinned" size={13} /></span>
                )}
                <span
                  className="post-cat"
                  style={{ color: cat.color, background: `${cat.color}22` }}
                >
                  <Icon name={cat.icon} size={12} /> {cat.label}
                </span>
                <span className="post-time">{relativeTime(post.createdAt)}</span>
              </div>
              <h4>{post.title}</h4>
              <div className="content">{post.content}</div>
              <div className="meta">Posted by {post.organization}</div>
            </div>
          );
        })
      )}
    </div>
  );
}));

export default CommunityPosts;

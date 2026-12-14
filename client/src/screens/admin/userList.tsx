import { useState } from 'react';
import { Field } from '../../components/form';
import { Pager } from '../../components/Pager';
import type { User } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import { useSettled } from '../../lib/useSettled';

const PAGE_SIZE = 20;

/** A searchable list of people, page by page. Riders and customers work the same way. */
export function useUserList<U extends User = User>(path: string) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const settledSearch = useSettled(search.trim());

  const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (status) query.set('status', status);
  if (settledSearch) query.set('search', settledSearch);
  const list = useLoad<{ users: U[]; total: number }>(`${path}?${query}`);
  return { ...list, filtered: !!(settledSearch || status), search, setSearch, status, setStatus, page, setPage };
}
type List = ReturnType<typeof useUserList>;

export function UserFilters({ list, statuses }: { list: Omit<List, 'data'>; statuses: Record<string, string> }) {
  return (
    <div className="filters">
      <Field
        label="Search"
        type="search"
        placeholder="Name, phone or email"
        value={list.search}
        onChange={(value) => {
          list.setSearch(value);
          list.setPage(1);
        }}
      />
      <div className="field">
        <label htmlFor="user-status">Status</label>
        <select
          id="user-status"
          value={list.status}
          onChange={(e) => {
            list.setStatus(e.target.value);
            list.setPage(1);
          }}
        >
          <option value="">All</option>
          {Object.entries(statuses).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export const UserPager = ({ list }: { list: List }) => (
  <Pager page={list.page} total={list.data?.total ?? 0} pageSize={PAGE_SIZE} onPage={list.setPage} />
);

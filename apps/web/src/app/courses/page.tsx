'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import CourseGrid from '../../components/CourseGrid';
import { Spinner, ErrorBox, Title, Empty } from '../../components/ui';

export default function Catalog() {
  const [search, setSearch] = useState('');
  const { data, error, isLoading } = useQuery({ queryKey: ['courses', search], queryFn: () => api(`/courses?limit=50&search=${encodeURIComponent(search)}`) });
  return <>
    <Title title="Course catalog" sub="Pick a course and start learning."><input className="field max-w-xs" aria-label="Search courses" placeholder="Search courses" value={search} onChange={(e) => setSearch(e.target.value)} maxLength={80} /></Title>
    {isLoading ? <Spinner /> : error ? <ErrorBox error={error} /> : data.items.length ? <CourseGrid items={data.items} /> : <Empty>No courses match your search.</Empty>}
  </>;
}

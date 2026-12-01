'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import MovieCard from './MovieCard';
import CustomSelect from './CustomSelect';
import SkeletonCard from './SkeletonCard';
import FeedbackState from './FeedbackState';
import { fetchFilteredMoviesResult, fetchGenresResult } from '../actions';
import { SERVICE_STATUS } from '../../src/services/service-result.js';
import { isUpcomingRelease } from '../../src/services/release-date.js';

export default function Dashboard({
  initialMovies,
  initialMoviesError = null,
  initialMoviesErrorStatus = null
}) {
  const initialMovieCount = initialMovies?.length || 0;
  const [movies, setMovies] = useState(initialMovies || []);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [movieError, setMovieError] = useState(initialMoviesError);
  const [movieErrorStatus, setMovieErrorStatus] = useState(
    initialMoviesErrorStatus
  );
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const hasMountedRef = useRef(false);
  const loadedFiltersRef = useRef(null);
  const observer = useRef();

  const [filters, setFilters] = useState({
    type: 'all',
    genre: 'all',
    year: 'all',
    rating: 'all'
  });

  const [genres, setGenres] = useState([]);

  useEffect(() => {
    let cancelled = false;
    async function loadGenres() {
      setGenres([]);
      try {
        const result = await fetchGenresResult(filters.type);
        if (!cancelled) setGenres(result.data);
      } catch {
        if (!cancelled) setGenres([]);
      }
    }
    loadGenres();
    return () => {
      cancelled = true;
    };
  }, [filters.type]);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      if (initialMovieCount > 0) {
        loadedFiltersRef.current = filters;
        return;
      }
    }

    let cancelled = false;
    async function loadInitialMovies() {
      try {
        setLoading(true);
        setHasMore(false);
        setPage(1);
        const result = await fetchFilteredMoviesResult({ ...filters, page: 1 });
        if (cancelled) return;
        loadedFiltersRef.current = filters;
        setMovieError(result.error);
        setMovieErrorStatus(result.status);
        setMovies(result.data);
        setHasMore(result.ok && result.data.length > 0);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadInitialMovies();
    return () => {
      cancelled = true;
    };
  }, [filters, initialMovieCount, reloadKey]);

  useEffect(() => {
    if (page === 1 || loadedFiltersRef.current !== filters) return;

    let cancelled = false;
    async function loadMoreMovies() {
      try {
        setLoadingMore(true);
        const result = await fetchFilteredMoviesResult({ ...filters, page });
        if (cancelled) return;
        setMovieError(result.error);
        setMovieErrorStatus(result.status);

        if (!result.ok || result.data.length === 0) {
          setHasMore(false);
        } else {
          setMovies((prev) => {
            // Remove duplicates se a API retornar os mesmos itens
            const newMovies = result.data.filter(
              (d) =>
                !prev.some(
                  (p) => p.id === d.id && p.media_type === d.media_type
                )
            );
            return [...prev, ...newMovies];
          });
        }
      } finally {
        if (!cancelled) setLoadingMore(false);
      }
    }

    loadMoreMovies();
    return () => {
      cancelled = true;
      setLoadingMore(false);
    };
  }, [page, filters]);

  const lastMovieElementRef = useCallback(
    (node) => {
      if (loading || loadingMore) return;
      if (observer.current) observer.current.disconnect();

      observer.current = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting && hasMore) {
          setPage((prevPage) => prevPage + 1);
        }
      });

      if (node) observer.current.observe(node);
    },
    [loading, loadingMore, hasMore]
  );

  useEffect(() => {
    return () => observer.current?.disconnect();
  }, []);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({
      ...prev,
      [name]: value,
      ...(name === 'type' ? { genre: 'all' } : {})
    }));
  };

  const retryMovies = () => {
    setMovieError(null);
    setMovieErrorStatus(null);
    setReloadKey((currentKey) => currentKey + 1);
  };

  const movieFeedbackVariant =
    movieErrorStatus === SERVICE_STATUS.MISSING_CONFIG ? 'warning' : 'error';

  const currentYear = new Date().getFullYear();
  const years = Array.from(new Array(50), (val, index) => currentYear - index);
  const releasedMovies = movies.filter((movie) => !isUpcomingRelease(movie));
  const upcomingMovies = movies.filter((movie) => isUpcomingRelease(movie));
  const lastMovie = upcomingMovies.at(-1) || releasedMovies.at(-1);

  const renderMovies = (items) =>
    items.map((movie) => (
      <div
        ref={movie === lastMovie ? lastMovieElementRef : undefined}
        key={`${movie.media_type}-${movie.id}`}
      >
        <MovieCard movie={movie} />
      </div>
    ));

  return (
    <section
      id="dashboard"
      className="dashboard-page"
      aria-labelledby="dashboard-title"
    >
      <div className="dashboard-hero">
        <h1 id="dashboard-title">Reelvio</h1>
      </div>
      <div
        className="filter-container dashboard-filters"
        role="search"
        aria-label="Filtros de conteúdo"
      >
        <CustomSelect
          ariaLabel="Filtrar por filmes ou séries"
          value={filters.type}
          onChange={(val) =>
            handleFilterChange({ target: { name: 'type', value: val } })
          }
          options={[
            { value: 'all', label: 'Filmes e séries' },
            { value: 'movie', label: 'Filmes' },
            { value: 'tv', label: 'Séries' }
          ]}
        />

        <CustomSelect
          displayLabel={filters.genre === 'all' ? 'Gêneros' : undefined}
          ariaLabel="Filtrar por gênero"
          value={filters.genre}
          onChange={(val) =>
            handleFilterChange({ target: { name: 'genre', value: val } })
          }
          options={[
            { value: 'all', label: 'Todos os gêneros' },
            ...genres.map((g) => ({ value: g.id.toString(), label: g.name }))
          ]}
        />

        <CustomSelect
          displayLabel={filters.year === 'all' ? 'Ano' : undefined}
          ariaLabel="Filtrar por ano"
          value={filters.year}
          onChange={(val) =>
            handleFilterChange({ target: { name: 'year', value: val } })
          }
          options={[
            { value: 'all', label: 'Todos os anos' },
            ...years.map((y) => ({ value: y.toString(), label: y.toString() }))
          ]}
        />

        <CustomSelect
          displayLabel={filters.rating === 'all' ? 'Classificação' : undefined}
          ariaLabel="Filtrar por classificação"
          value={filters.rating}
          onChange={(val) =>
            handleFilterChange({ target: { name: 'rating', value: val } })
          }
          options={[
            { value: 'all', label: 'Todas' },
            { value: '8', label: '8+' },
            { value: '7', label: '7+' },
            { value: '6', label: '6+' },
            { value: '5', label: '5+' }
          ]}
        />
      </div>

      <div className="dashboard-results-heading">
        <p className="dashboard-eyebrow">Em alta agora</p>
      </div>

      <div
        id="movie-container"
        className="movie-container"
        role="region"
        aria-label="Lista de Filmes e Séries Encontrados"
        aria-live="polite"
        aria-busy={loading || loadingMore}
      >
        {loading ? (
          Array.from({ length: 10 }).map((_, i) => <SkeletonCard key={i} />)
        ) : movieError && movies.length === 0 ? (
          <FeedbackState
            variant={movieFeedbackVariant}
            title={
              movieErrorStatus === SERVICE_STATUS.MISSING_CONFIG
                ? 'Configuração necessária'
                : 'Não conseguimos carregar os conteúdos'
            }
            message={movieError}
            actionLabel="Tentar novamente"
            onAction={retryMovies}
          />
        ) : movies.length > 0 ? (
          <>
            {renderMovies(releasedMovies)}

            {/* Exibe Skeletons extras no final durante o Infinite Scroll */}
            {loadingMore &&
              Array.from({ length: 5 }).map((_, i) => (
                <SkeletonCard key={`skel-${i}`} />
              ))}

            {movieError && (
              <FeedbackState
                variant={movieFeedbackVariant}
                title="Não conseguimos carregar mais conteúdos"
                message={movieError}
                actionLabel="Tentar novamente"
                onAction={retryMovies}
              />
            )}
          </>
        ) : (
          <FeedbackState
            title="Nenhum conteúdo encontrado"
            message="Tente remover algum filtro ou pesquisar por outro tipo de conteúdo."
          />
        )}
      </div>
      {!loading && upcomingMovies.length > 0 && (
        <section aria-labelledby="upcoming-title">
          <div className="dashboard-results-heading">
            <h2 id="upcoming-title" className="dashboard-eyebrow">
              Em breve
            </h2>
          </div>
          <div className="movie-container">{renderMovies(upcomingMovies)}</div>
        </section>
      )}
    </section>
  );
}

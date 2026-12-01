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
  const loadedPageRef = useRef(1);
  const observer = useRef();
  const upcomingRef = useRef(null);
  const gridRef = useRef(null);
  const [gridColumns, setGridColumns] = useState(1);
  const [carouselPages, setCarouselPages] = useState(1);
  const [carouselPage, setCarouselPage] = useState(0);
  const [localToday, setLocalToday] = useState(null);

  const [filters, setFilters] = useState({
    type: 'all',
    genre: 'all',
    year: 'all',
    rating: 'all'
  });

  const [genres, setGenres] = useState([]);

  useEffect(() => {
    let timer;
    const updateToday = () => {
      clearTimeout(timer);
      const now = new Date();
      setLocalToday(now);
      const midnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1
      );
      timer = setTimeout(updateToday, midnight.getTime() - now.getTime() + 50);
    };
    updateToday();
    window.addEventListener('focus', updateToday);
    document.addEventListener('visibilitychange', updateToday);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', updateToday);
      document.removeEventListener('visibilitychange', updateToday);
    };
  }, []);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const updateColumns = () => {
      const tracks = getComputedStyle(grid)
        .gridTemplateColumns.split(' ')
        .filter(Boolean);
      setGridColumns(Math.max(1, tracks.length));
    };
    const resizeObserver = new ResizeObserver(updateColumns);
    resizeObserver.observe(grid);
    updateColumns();
    return () => resizeObserver.disconnect();
  }, []);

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
        loadedPageRef.current = 1;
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
        loadedPageRef.current = 1;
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
        loadedPageRef.current = page;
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
      if (observer.current) observer.current.disconnect();
      if (
        loading ||
        loadingMore ||
        !hasMore ||
        movieError ||
        loadedPageRef.current !== page ||
        !localToday ||
        movies.filter((movie) => !isUpcomingRelease(movie, localToday)).length <
          gridColumns * 4 ||
        movies.filter((movie) => !isUpcomingRelease(movie, localToday)).length %
          gridColumns !==
          0
      )
        return;

      observer.current = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting && hasMore) {
          setPage((prevPage) => prevPage + 1);
        }
      });

      if (node) observer.current.observe(node);
    },
    [
      loading,
      loadingMore,
      hasMore,
      movieError,
      page,
      movies,
      gridColumns,
      localToday
    ]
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
  const releasedMovies = localToday
    ? movies.filter((movie) => !isUpcomingRelease(movie, localToday))
    : [];
  const upcomingMovies = localToday
    ? movies.filter((movie) => isUpcomingRelease(movie, localToday))
    : [];
  useEffect(() => {
    if (
      loading ||
      !localToday ||
      loadingMore ||
      !hasMore ||
      movieError ||
      !movies.length ||
      loadedFiltersRef.current !== filters ||
      loadedPageRef.current !== page ||
      (releasedMovies.length >= gridColumns * 4 &&
        releasedMovies.length % gridColumns === 0)
    )
      return;
    setPage((current) => current + 1);
  }, [
    loading,
    localToday,
    loadingMore,
    hasMore,
    movieError,
    movies.length,
    filters,
    page,
    releasedMovies.length,
    gridColumns
  ]);
  useEffect(() => {
    const carousel = upcomingRef.current;
    if (!carousel) return;
    const update = () => {
      if (!carousel.clientWidth) return;
      const distance = Math.max(0, carousel.scrollWidth - carousel.clientWidth);
      const pages = Math.max(1, Math.ceil(distance / carousel.clientWidth) + 1);
      setCarouselPages(pages);
      setCarouselPage(
        distance
          ? Math.round((carousel.scrollLeft / distance) * (pages - 1))
          : 0
      );
    };
    const observer = new ResizeObserver(update);
    observer.observe(carousel);
    carousel.addEventListener('scroll', update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      carousel.removeEventListener('scroll', update);
    };
  }, [upcomingMovies.length, loading]);
  const firstMovies = releasedMovies.slice(0, gridColumns * 4);
  const remainingMovies = releasedMovies.slice(gridColumns * 4);
  const renderMovies = (items) =>
    items.map((movie) => (
      <div key={`${movie.media_type}-${movie.id}`}>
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
        ref={gridRef}
        id="movie-container"
        className="movie-container"
        role="region"
        aria-label="Lista de Filmes e Séries Encontrados"
        aria-live="polite"
        aria-busy={loading || loadingMore}
      >
        {loading || !localToday ? (
          Array.from({ length: gridColumns * 4 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))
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
            {renderMovies(firstMovies)}
            {hasMore &&
              !movieError &&
              firstMovies.length < gridColumns * 4 &&
              Array.from({ length: gridColumns * 4 - firstMovies.length }).map(
                (_, i) => <SkeletonCard key={`initial-skeleton-${i}`} />
              )}
          </>
        ) : (
          <FeedbackState
            title="Nenhum conteúdo encontrado"
            message="Tente remover algum filtro ou pesquisar por outro tipo de conteúdo."
          />
        )}
      </div>
      {!loading && localToday && movies.length > 0 && (
        <section className="upcoming-section" aria-labelledby="upcoming-title">
          <div className="upcoming-heading">
            <h2 id="upcoming-title">Em breve</h2>
            <div className="upcoming-controls">
              <button
                type="button"
                disabled={upcomingMovies.length === 0}
                title="Ver anteriores"
                aria-label="Ver lançamentos anteriores"
                onClick={() =>
                  upcomingRef.current?.scrollBy({
                    left: -upcomingRef.current.clientWidth * 0.8,
                    behavior: 'smooth'
                  })
                }
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                disabled={upcomingMovies.length === 0}
                title="Ver próximos"
                aria-label="Ver próximos lançamentos"
                onClick={() =>
                  upcomingRef.current?.scrollBy({
                    left: upcomingRef.current.clientWidth * 0.8,
                    behavior: 'smooth'
                  })
                }
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            </div>
          </div>
          {upcomingMovies.length > 0 ? (
            <div
              ref={upcomingRef}
              className="upcoming-carousel"
              tabIndex={0}
              role="region"
              aria-label="Lançamentos em breve"
            >
              {renderMovies(upcomingMovies)}
            </div>
          ) : (
            <p>
              Nenhum lançamento futuro encontrado nos resultados carregados.
            </p>
          )}
          {upcomingMovies.length > 0 && carouselPages > 1 && (
            <div className="upcoming-dots" aria-label="Páginas dos lançamentos">
              {Array.from({ length: carouselPages }, (_, index) => (
                <button
                  key={index}
                  type="button"
                  className={index === carouselPage ? 'is-active' : ''}
                  aria-label={`Ir para página ${index + 1} de lançamentos`}
                  aria-current={index === carouselPage ? 'true' : undefined}
                  onClick={() => {
                    const carousel = upcomingRef.current;
                    if (carousel)
                      carousel.scrollTo({
                        left:
                          ((carousel.scrollWidth - carousel.clientWidth) *
                            index) /
                          (carouselPages - 1),
                        behavior: 'smooth'
                      });
                  }}
                />
              ))}
            </div>
          )}
        </section>
      )}
      {!loading && localToday && movies.length > 0 && (
        <div
          className="movie-container"
          aria-label="Mais filmes e séries"
          aria-busy={loadingMore}
        >
          {renderMovies(remainingMovies)}
          {hasMore &&
            !movieError &&
            firstMovies.length >= gridColumns * 4 &&
            (loadingMore || remainingMovies.length % gridColumns !== 0) &&
            Array.from({
              length: gridColumns - (remainingMovies.length % gridColumns)
            }).map((_, i) => <SkeletonCard key={`skel-${i}`} />)}
          {movieError && (
            <FeedbackState
              variant={movieFeedbackVariant}
              title="Não conseguimos carregar mais conteúdos"
              message={movieError}
              actionLabel="Tentar novamente"
              onAction={retryMovies}
            />
          )}
        </div>
      )}
      {!loading && localToday && movies.length > 0 && (
        <div ref={lastMovieElementRef} aria-hidden="true" />
      )}
    </section>
  );
}

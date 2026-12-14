package com.lifeflow.repository;

import com.lifeflow.dto.DashboardDtos;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Repository
public class DashboardJdbcRepository {

    private final JdbcTemplate jdbcTemplate;

    public DashboardJdbcRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<DashboardDtos.MonthlyTrendPointDto> fetchMonthlyTrends(int monthsBack) {
        LocalDate startDate = LocalDate.now().minusMonths(monthsBack - 1L).withDayOfMonth(1);

        String donationSql = """
                SELECT DATE_FORMAT(donation_date, '%Y-%m') AS ym, COUNT(*) AS cnt
                FROM blood_donations
                WHERE donation_date >= ?
                GROUP BY DATE_FORMAT(donation_date, '%Y-%m')
                ORDER BY ym ASC
                """;

        String requestSql = """
                SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym, COUNT(*) AS cnt
                FROM blood_requests
                WHERE created_at >= ?
                GROUP BY DATE_FORMAT(created_at, '%Y-%m')
                ORDER BY ym ASC
                """;

        Map<String, Long> donationsByMonth = new LinkedHashMap<>();
        jdbcTemplate.query(donationSql, rs -> {
            donationsByMonth.put(rs.getString("ym"), rs.getLong("cnt"));
        }, startDate);

        Map<String, Long> requestsByMonth = new LinkedHashMap<>();
        jdbcTemplate.query(requestSql, rs -> {
            requestsByMonth.put(rs.getString("ym"), rs.getLong("cnt"));
        }, startDate.atStartOfDay());

        DateTimeFormatter ymFormatter = DateTimeFormatter.ofPattern("yyyy-MM");
        List<DashboardDtos.MonthlyTrendPointDto> points = new ArrayList<>();
        for (int i = 0; i < monthsBack; i++) {
            LocalDate cursor = startDate.plusMonths(i);
            String key = cursor.format(ymFormatter);
            points.add(new DashboardDtos.MonthlyTrendPointDto(
                    key,
                    donationsByMonth.getOrDefault(key, 0L),
                    requestsByMonth.getOrDefault(key, 0L)
            ));
        }
        return points;
    }

    public List<Map<String, Object>> fetchBloodGroupFulfillmentReport() {
        String sql = """
                SELECT r.blood_group,
                       COUNT(*) AS total_requests,
                       SUM(CASE WHEN r.status = 'ISSUED' THEN 1 ELSE 0 END) AS issued_count,
                       SUM(CASE WHEN r.status = 'PENDING' THEN 1 ELSE 0 END) AS pending_count,
                       COALESCE(SUM(r.units_requested), 0) AS total_units_requested
                FROM blood_requests r
                GROUP BY r.blood_group
                ORDER BY total_requests DESC
                """;
        return jdbcTemplate.queryForList(sql);
    }
}
